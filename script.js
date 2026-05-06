// ========== INISIALISASI FIREBASE ==========
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, set, get, child, update, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ========== SESSION ==========
function setSession(user) { localStorage.setItem('currentUser', user); }
function getSession() { return localStorage.getItem('currentUser'); }
function clearSession() { localStorage.removeItem('currentUser'); }

// ========== REGISTER ==========
if (window.location.pathname.includes('register.html')) {
    window.onload = () => {
        document.getElementById('registerBtn').onclick = async () => {
            const username = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            const confirm = document.getElementById('confirmPassword').value;
            
            if (!username || !password) return alert('Isi semua field!');
            if (password !== confirm) return alert('Password tidak cocok!');
            if (password.length < 4) return alert('Password minimal 4 karakter!');
            
            const snapshot = await get(child(ref(db), `users/${username}`));
            if (snapshot.exists()) return alert('Username sudah terdaftar!');
            
            await set(ref(db, `users/${username}`), {
                username, password, balance: 0, gameMode: 'Easy', freeSpins: 5, createdAt: new Date().toISOString()
            });
            
            alert('✅ Pendaftaran berhasil! Silakan login.');
            window.location.href = 'login.html';
        };
    };
}

// ========== LOGIN ==========
if (window.location.pathname.includes('login.html')) {
    window.onload = () => {
        document.getElementById('loginBtn').onclick = async () => {
            const username = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            
            if (!username || !password) return alert('Isi semua field!');
            
            const snapshot = await get(child(ref(db), `users/${username}`));
            if (!snapshot.exists()) return alert('Username tidak ditemukan!');
            
            const userData = snapshot.val();
            if (userData.password !== password) return alert('Password salah!');
            
            setSession(username);
            alert('✅ Login berhasil!');
            window.location.href = 'dashboard.html';
        };
    };
}

// ========== DASHBOARD ==========
if (window.location.pathname.includes('dashboard.html')) {
    const username = getSession();
    if (!username) window.location.href = 'login.html';
    
    let currentUserData = null;
    
    async function loadData() {
        const snapshot = await get(ref(db, `users/${username}`));
        if (!snapshot.exists()) { clearSession(); window.location.href = 'login.html'; return; }
        currentUserData = snapshot.val();
        document.getElementById('displayUsername').innerText = currentUserData.username;
        document.getElementById('displayBalance').innerText = currentUserData.balance;
        document.getElementById('displayMode').innerText = currentUserData.gameMode;
        if (currentUserData.freeSpins > 0) alert(`Selamat datang! Sisa free spin: ${currentUserData.freeSpins}`);
    }
    
    async function updateBalance(newBalance, freeSpins = null) {
        const updates = { balance: newBalance };
        if (freeSpins !== null) updates.freeSpins = freeSpins;
        await update(ref(db, `users/${username}`), updates);
        document.getElementById('displayBalance').innerText = newBalance;
        currentUserData.balance = newBalance;
        if (freeSpins !== null) currentUserData.freeSpins = freeSpins;
    }
    
    // SLOT GAME
    function showSlotGame() {
        document.getElementById('gameContent').innerHTML = `
            <div class="slot-machine">
                <div class="slot-reel" id="r1">7</div>
                <div class="slot-reel" id="r2">7</div>
                <div class="slot-reel" id="r3">7</div>
            </div>
            <button class="game-button" id="spinAction">SPIN (BET 50)</button>
            <div id="result" class="result-text"></div>
        `;
        
        document.getElementById('spinAction').onclick = async () => {
            let balance = currentUserData.balance;
            let freeSpins = currentUserData.freeSpins;
            let mode = currentUserData.gameMode;
            let isFree = false;
            
            if (freeSpins > 0) { isFree = true; freeSpins--; }
            else if (balance < 50) { alert('Saldo tidak cukup!'); return; }
            else { balance -= 50; }
            
            const fruits = ['7', '7', 'BAR', 'CHERRY', 'GRAPE', 'ORANGE'];
            const r1 = fruits[Math.floor(Math.random() * fruits.length)];
            const r2 = fruits[Math.floor(Math.random() * fruits.length)];
            const r3 = fruits[Math.floor(Math.random() * fruits.length)];
            
            document.getElementById('r1').innerText = r1;
            document.getElementById('r2').innerText = r2;
            document.getElementById('r3').innerText = r3;
            
            let chance = mode === 'Easy' ? 0.4 : mode === 'Medium' ? 0.25 : 0.1;
            let win = false;
            let winAmount = 0;
            
            if (r1 === r2 && r2 === r3) { win = true; winAmount = 250; }
            else if (Math.random() < chance) { win = true; winAmount = 100; }
            
            let msg = '';
            if (win && !isFree) { balance += winAmount; msg = `🎉 MENANG! +${winAmount}`; }
            else if (!win && !isFree) { msg = `😢 KALAH! -50`; }
            else if (win && isFree) { msg = `🎉 MENANG! +${winAmount} (FREE SPIN)`; }
            else { msg = `😢 KALAH! (FREE SPIN, tidak mengurangi saldo)`; }
            
            if (isFree) msg += ` | Sisa free spin: ${freeSpins}`;
            
            const resultDiv = document.getElementById('result');
            resultDiv.innerText = msg;
            resultDiv.className = `result-text ${win ? 'result-win' : 'result-lose'}`;
            
            await updateBalance(balance, freeSpins);
            currentUserData.freeSpins = freeSpins;
        };
    }
    
    // POKER GAME
    function showPokerGame() {
        document.getElementById('gameContent').innerHTML = `
            <div class="poker-card" id="pokerCard">?</div>
            <div class="poker-buttons">
                <button id="guessHigh">TINGGI (8-13)</button>
                <button id="guessLow">RENDAH (1-7)</button>
            </div>
            <div id="pokerResult" class="result-text"></div>
        `;
        
        const cards = ['A',2,3,4,5,6,7,8,9,10,'J','Q','K'];
        const values = {'A':1,'J':11,'Q':12,'K':13};
        
        const play = async (guess) => {
            let balance = currentUserData.balance;
            if (balance < 30) { alert('Saldo tidak cukup!'); return; }
            
            const card = cards[Math.floor(Math.random() * cards.length)];
            const value = typeof card === 'number' ? card : values[card];
            document.getElementById('pokerCard').innerText = card;
            
            let win = (guess === 'high' && value >= 8) || (guess === 'low' && value <= 7);
            balance -= 30;
            if (win) balance += 60;
            
            const msg = win ? `🎉 MENANG! +30` : `😢 KALAH! -30`;
            const resultDiv = document.getElementById('pokerResult');
            resultDiv.innerText = msg;
            resultDiv.className = `result-text ${win ? 'result-win' : 'result-lose'}`;
            
            await updateBalance(balance);
        };
        
        document.getElementById('guessHigh').onclick = () => play('high');
        document.getElementById('guessLow').onclick = () => play('low');
    }
    
    // TAB SWITCH
    document.getElementById('spinGameBtn').onclick = () => {
        document.getElementById('spinGameBtn').classList.add('active');
        document.getElementById('pokerGameBtn').classList.remove('active');
        showSlotGame();
    };
    document.getElementById('pokerGameBtn').onclick = () => {
        document.getElementById('pokerGameBtn').classList.add('active');
        document.getElementById('spinGameBtn').classList.remove('active');
        showPokerGame();
    };
    
    // BUTTONS
    document.getElementById('depositBtn').onclick = () => alert('Hubungi admin: WA 08123456789');
    document.getElementById('withdrawBtn').onclick = () => alert('Hubungi admin: WA 08123456789');
    document.getElementById('settingsBtn').onclick = () => alert(`Username: ${username}\nMode: ${currentUserData?.gameMode}\nFree Spin: ${currentUserData?.freeSpins}`);
    document.getElementById('logoutBtn').onclick = () => { clearSession(); window.location.href = 'index.html'; };
    
    await loadData();
    showSlotGame();
}

// ========== ADMIN PANEL ==========
if (window.location.pathname.includes('admin.html')) {
    const ADMIN_PASSWORD = 'admin123';
    
    function isAdminLoggedIn() { return localStorage.getItem('adminSession') === 'true'; }
    function setAdminSession(status) { status ? localStorage.setItem('adminSession', 'true') : localStorage.removeItem('adminSession'); }
    
    if (isAdminLoggedIn()) {
        document.getElementById('adminLogin').style.display = 'none';
        document.getElementById('adminDashboard').style.display = 'block';
        loadAllUsers();
    }
    
    document.getElementById('verifyBtn').onclick = () => {
        if (document.getElementById('adminPassword').value === ADMIN_PASSWORD) {
            setAdminSession(true);
            document.getElementById('adminLogin').style.display = 'none';
            document.getElementById('adminDashboard').style.display = 'block';
            loadAllUsers();
        } else { alert('Password salah!'); }
    };
    
    document.getElementById('logoutAdminBtn').onclick = () => { setAdminSession(false); location.reload(); };
    
    async function loadAllUsers() {
        const snapshot = await get(ref(db, 'users'));
        if (!snapshot.exists()) return;
        
        const users = snapshot.val();
        const tbody = document.getElementById('userTableBody');
        const selectUser = document.getElementById('selectUser');
        const selectUser2 = document.getElementById('selectUser2');
        
        tbody.innerHTML = '';
        selectUser.innerHTML = '<option value="">Pilih User</option>';
        selectUser2.innerHTML = '<option value="">Pilih User</option>';
        
        for (const [username, data] of Object.entries(users)) {
            tbody.innerHTML += `<tr><td>${username}</td><td>${data.password}</td><td>${data.balance}</td><td>${data.gameMode}</td><td>${data.freeSpins}</td><td><button class="admin-btn admin-btn-danger" onclick="deleteUser('${username}')">Hapus</button></td></tr>`;
            selectUser.innerHTML += `<option value="${username}">${username}</option>`;
            selectUser2.innerHTML += `<option value="${username}">${username}</option>`;
        }
    }
    
    window.deleteUser = async (username) => {
        if (confirm(`Hapus ${username}?`)) {
            await remove(ref(db, `users/${username}`));
            loadAllUsers();
        }
    };
    
    document.getElementById('changeModeBtn').onclick = async () => {
        const username = document.getElementById('selectUser').value;
        const mode = document.getElementById('selectMode').value;
        if (!username) return alert('Pilih user!');
        await update(ref(db, `users/${username}`), { gameMode: mode });
        alert(`Mode ${mode} untuk ${username} berhasil diubah!`);
        loadAllUsers();
    };
    
    document.getElementById('updateBalanceBtn').onclick = async () => {
        const username = document.getElementById('selectUser2').value;
        const amount = parseInt(document.getElementById('amount').value);
        if (!username) return alert('Pilih user!');
        if (isNaN(amount)) return alert('Masukkan jumlah!');
        
        const snapshot = await get(ref(db, `users/${username}`));
        const newBalance = (snapshot.val()?.balance || 0) + amount;
        await update(ref(db, `users/${username}`), { balance: newBalance });
        alert(`Saldo ${username} diupdate! Saldo baru: ${newBalance}`);
        loadAllUsers();
    };
}