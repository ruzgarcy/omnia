// --- GLOBAL STATE & UTILITIES ---
window.AppState = {
    currentGame: null,
    activeGameCleanup: null, // Function to call when game closes
    history: []
};

window.showNotification = function (message, type = 'info') {
    const container = document.getElementById('notification-container');
    if (!container) {
        console.log("Notification:", message);
        return;
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let icon = 'info-circle';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'exclamation-circle';

    toast.innerHTML = `<i class="fas fa-${icon}"></i><span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

// Replace global alert if possible to catch untracked ones
// window.alert = (msg) => window.showNotification(msg, 'info'); 
// But better to replace explicitly to control 'type'


// --- GAME LIFECYCLE MANAGEMENT ---

window.openGame = function (gameId) {
    const game = games[gameId];
    if (!game) return;

    // 1. Close any existing game first
    if (window.AppState.currentGame) {
        window.closeGame();
    }

    // 2. Update UI
    document.getElementById('hub-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');
    document.getElementById('game-title').innerText = game.title;

    // 3. Prepare Container
    const container = document.getElementById('active-game-container');
    container.innerHTML = '';

    // 4. Initialize New Game
    window.AppState.currentGame = gameId;
    if (game.init) {
        // init function can return a cleanup function
        const cleanup = game.init(container);
        if (typeof cleanup === 'function') {
            window.AppState.activeGameCleanup = cleanup;
        }
    } else {
        container.innerHTML = '<p class="center-flex" style="margin-top:50px;">Bu oyun yapım aşamasında...</p>';
    }
};

window.closeGame = function () {
    // 1. Run Cleanup if exists
    if (typeof window.AppState.activeGameCleanup === 'function') {
        try {
            window.AppState.activeGameCleanup();
        } catch (e) {
            console.error("Cleanup error:", e);
        }
    }
    window.AppState.activeGameCleanup = null;
    window.AppState.currentGame = null;

    // 2. Update UI
    document.getElementById('game-screen').classList.remove('active');
    document.getElementById('hub-screen').classList.add('active');

    // 3. Clear Container
    const container = document.getElementById('active-game-container');
    container.innerHTML = '';
};



function initSpace(container) {
    let ctx, shipX, lasers, enemies, gameLoop, score;
    let width = 300, height = 400;
    let difficulty = 'Normal'; // Easy, Normal, Hard
    let duration = 60; // 60s, 90s, Infinity
    let timeLeft = 60;
    let isFiring = false;
    let fireInterval;
    let moveLeft = false;
    let moveRight = false;

    const speeds = { 'Kolay': 2, 'Normal': 4, 'Zor': 7 };
    const enemyRates = { 'Kolay': 0.03, 'Normal': 0.05, 'Zor': 0.08 };

    container.innerHTML = `
        <div class="center-flex">
            <div id="space-menu">
                <h3>Uzay Savaşı 🚀</h3>
                <div style="margin:10px 0;">
                    <label>Zorluk:</label>
                    <select id="space-diff" style="padding:5px; border-radius:5px; background:#333; color:white; border:none;">
                        <option value="Kolay">Kolay</option>
                        <option value="Normal" selected>Normal</option>
                        <option value="Zor">Zor</option>
                    </select>
                </div>
                <div style="margin:10px 0;">
                    <label>Süre:</label>
                    <select id="space-dur" style="padding:5px; border-radius:5px; background:#333; color:white; border:none;">
                        <option value="60">60 Saniye</option>
                        <option value="90">90 Saniye</option>
                        <option value="Infinity">Sonsuz</option>
                    </select>
                </div>
                <button id="space-start-btn" class="btn" style="margin-top:10px; background:#2ecc71;">OYNA</button>
            </div>

            <div id="space-game" style="display:none;">
                <div style="display:flex; justify-content:space-between; width:300px; margin-bottom:5px;">
                    <span id="space-score">Skor: 0</span>
                    <span id="space-time">Süre: 60</span>
                </div>
                <canvas id="space-canvas" width="300" height="400" style="background: #000; border: 2px solid #333; border-radius: 5px;"></canvas>
                
                <div style="display:flex; gap:10px; margin-top:10px;">
                    <button id="space-left" class="btn" style="padding:15px; font-size:1.5rem; user-select:none;">⬅️</button>
                    <button id="space-fire" class="btn" style="padding:15px; font-size:1.5rem; background:#e74c3c; user-select:none;">🔥</button>
                    <button id="space-right" class="btn" style="padding:15px; font-size:1.5rem; user-select:none;">➡️</button>
                </div>
                <button id="space-back-btn" class="btn" style="margin-top:10px; background:#555;">Menü</button>
            </div>
        </div>
    `;

    const startGame = () => {
        difficulty = document.getElementById('space-diff').value;
        const d = document.getElementById('space-dur').value;
        duration = d === 'Infinity' ? Infinity : parseInt(d);
        timeLeft = duration;

        document.getElementById('space-menu').style.display = 'none';
        document.getElementById('space-game').style.display = 'block';

        const canvas = document.getElementById('space-canvas');
        ctx = canvas.getContext('2d');
        shipX = width / 2;
        lasers = [];
        enemies = [];
        score = 0;
        moveLeft = false;
        moveRight = false;

        updateUI();

        if (gameLoop) clearInterval(gameLoop);
        gameLoop = setInterval(update, 30);
    };

    const updateUI = () => {
        document.getElementById('space-score').innerText = 'Skor: ' + score;
        document.getElementById('space-time').innerText = duration === Infinity ? '∞' : 'Süre: ' + Math.ceil(timeLeft);
    };

    const fireLaser = () => {
        lasers.push({ x: shipX, y: height - 40 });
    };

    const startFire = () => {
        if (isFiring) return;
        isFiring = true;
        fireLaser();
        fireInterval = setInterval(fireLaser, 200);
    };

    const stopFire = () => {
        isFiring = false;
        clearInterval(fireInterval);
    };

    function update() {
        if (!document.getElementById('space-canvas')) {
            clearInterval(gameLoop);
            return;
        }

        if (moveLeft) shipX -= 6;
        if (moveRight) shipX += 6;
        if (shipX < 15) shipX = 15;
        if (shipX > width - 15) shipX = width - 15;

        if (duration !== Infinity) {
            timeLeft -= 0.03;
            if (timeLeft <= 0) {
                gameOver();
                return;
            }
        }
        updateUI();

        // Draw BG
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, width, height);

        // Ship
        ctx.fillStyle = '#3498db';
        ctx.beginPath();
        ctx.moveTo(shipX, height - 30);
        ctx.lineTo(shipX - 10, height - 10);
        ctx.lineTo(shipX + 10, height - 10);
        ctx.fill();

        // Lasers
        ctx.fillStyle = '#e74c3c';
        for (let i = lasers.length - 1; i >= 0; i--) {
            lasers[i].y -= 10;
            ctx.fillRect(lasers[i].x - 2, lasers[i].y, 4, 10);
            if (lasers[i].y < 0) {
                lasers.splice(i, 1);
            }
        }

        // Enemies
        if (Math.random() < enemyRates[difficulty]) {
            enemies.push({ x: Math.random() * (width - 20) + 10, y: -20 });
        }

        ctx.fillStyle = '#2ecc71';
        for (let i = enemies.length - 1; i >= 0; i--) {
            enemies[i].y += speeds[difficulty];
            ctx.fillRect(enemies[i].x - 10, enemies[i].y - 10, 20, 20);

            for (let j = lasers.length - 1; j >= 0; j--) {
                if (Math.abs(lasers[j].x - enemies[i].x) < 15 && Math.abs(lasers[j].y - enemies[i].y) < 15) {
                    enemies.splice(i, 1);
                    lasers.splice(j, 1);
                    score += 10;
                    break;
                }
            }
            if (i < enemies.length && enemies[i].y > height) {
                enemies.splice(i, 1);
                score = Math.max(0, score - 5);
            }
        }
    }

    const gameOver = () => {
        clearInterval(gameLoop);
        stopFire();
        showNotification(`Oyun Bitti! Skorun: ${score}`, 'info');
        initSpace(container);
    };

    document.getElementById('space-start-btn').onclick = startGame;
    document.getElementById('space-back-btn').onclick = () => initSpace(container);

    const leftBtn = document.getElementById('space-left');
    const rightBtn = document.getElementById('space-right');
    const fireBtn = document.getElementById('space-fire');

    const handleLeft = (state) => moveLeft = state;
    const handleRight = (state) => moveRight = state;

    leftBtn.onmousedown = () => handleLeft(true);
    leftBtn.onmouseup = () => handleLeft(false);
    leftBtn.onmouseleave = () => handleLeft(false);
    leftBtn.ontouchstart = (e) => { e.preventDefault(); handleLeft(true); };
    leftBtn.ontouchend = (e) => { e.preventDefault(); handleLeft(false); };

    rightBtn.onmousedown = () => handleRight(true);
    rightBtn.onmouseup = () => handleRight(false);
    rightBtn.onmouseleave = () => handleRight(false);
    rightBtn.ontouchstart = (e) => { e.preventDefault(); handleRight(true); };
    rightBtn.ontouchend = (e) => { e.preventDefault(); handleRight(false); };

    fireBtn.onmousedown = startFire;
    fireBtn.onmouseup = stopFire;
    fireBtn.onmouseleave = stopFire;
    fireBtn.ontouchstart = (e) => { e.preventDefault(); startFire(); };
    fireBtn.ontouchend = (e) => { e.preventDefault(); stopFire(); };
}

function initSnake(container) {
    let ctx, snake, food, dx, dy, score, gameLoop;
    let speed = 100;
    const size = 15;
    const tileCount = 20; // 300 / 15

    container.innerHTML = `
        <div class="center-flex">
             <div id="snake-menu">
                <h3>Yılan Oyunu 🐍</h3>
                <div style="margin:10px 0;">
                    <label>Hız:</label>
                    <select id="snake-speed" style="padding:5px; border-radius:5px; background:#333; color:white; border:none;">
                        <option value="200">Yavaş</option>
                        <option value="150" selected>Normal</option>
                        <option value="110">Hızlı</option>
                        <option value="80">Çok Hızlı</option>
                    </select>
                </div>
                <button id="snake-start-btn" class="btn" style="margin-top:10px; background:#2ecc71;">BAŞLA</button>
            </div>

            <div id="snake-game" style="display:none;">
                <canvas id="snake-canvas" width="300" height="300" style="background:black; border:2px solid #555;"></canvas>
                <div id="snake-score" style="margin-top:10px; font-size:1.2rem;">Skor: 0</div>
                
                <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:5px; margin-top:10px;">
                    <div></div><button id="snake-up" class="btn">⬆️</button><div></div>
                    <button id="snake-left" class="btn">⬅️</button><div></div><button id="snake-right" class="btn">➡️</button>
                    <div></div><button id="snake-down" class="btn">⬇️</button><div></div>
                </div>
                 <button onclick="initSnake(document.getElementById('active-game-container'))" class="btn" style="margin-top:10px; background:#555;">Menü</button>
            </div>
        </div>
    `;

    const startSnake = () => {
        speed = parseInt(document.getElementById('snake-speed').value);

        document.getElementById('snake-menu').style.display = 'none';
        document.getElementById('snake-game').style.display = 'block';

        const canvas = document.getElementById('snake-canvas');
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        snake = [{ x: 10, y: 10 }];
        food = { x: 15, y: 15 };
        dx = 0;
        dy = 0;
        score = 0;
        document.getElementById('snake-score').innerText = 'Skor: ' + score;

        if (gameLoop) clearInterval(gameLoop);
        gameLoop = setInterval(updateSnake, speed);
    };

    const snakeDir = (x, y) => {
        if ((dx === 0 && dy === 0) || (dx !== -x && dy !== -y)) {
            dx = x;
            dy = y;
        }
    };

    function updateSnake() {
        if (!document.getElementById('snake-canvas')) {
            clearInterval(gameLoop);
            return;
        }

        if (dx === 0 && dy === 0) {
            // Basic render initial state
            ctx.fillStyle = 'black';
            ctx.fillRect(0, 0, 300, 300);
            ctx.fillStyle = 'lime';
            snake.forEach(s => ctx.fillRect(s.x * size, s.y * size, size - 2, size - 2));
            return;
        }

        const head = { x: snake[0].x + dx, y: snake[0].y + dy };

        if (head.x < 0 || head.x >= tileCount || head.y < 0 || head.y >= tileCount || snake.some(s => s.x === head.x && s.y === head.y)) {
            dx = 0; dy = 0;
            showNotification('Oyun Bitti! Skor: ' + score, 'info');
            initSnake(container); // Reset
            return;
        }

        snake.unshift(head);

        if (head.x === food.x && head.y === food.y) {
            score++;
            document.getElementById('snake-score').innerText = 'Skor: ' + score;
            let valid = false;
            while (!valid) {
                food = {
                    x: Math.floor(Math.random() * tileCount),
                    y: Math.floor(Math.random() * tileCount)
                };
                valid = !snake.some(s => s.x === food.x && s.y === food.y);
            }
        } else {
            snake.pop();
        }

        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, 300, 300);

        ctx.fillStyle = 'lime';
        snake.forEach(s => ctx.fillRect(s.x * size, s.y * size, size - 2, size - 2));

        ctx.fillStyle = 'red';
        ctx.fillRect(food.x * size, food.y * size, size - 2, size - 2);
    }

    // Event Listeners
    document.getElementById('snake-start-btn').onclick = startSnake;
    document.getElementById('snake-up').onclick = () => snakeDir(0, -1);
    document.getElementById('snake-left').onclick = () => snakeDir(-1, 0);
    document.getElementById('snake-right').onclick = () => snakeDir(1, 0);
    document.getElementById('snake-down').onclick = () => snakeDir(0, 1);

    // Keyboard support - unique to this game instance
    const keyHandler = (e) => {
        if (!document.getElementById('snake-canvas')) return;
        switch (e.key) {
            case 'ArrowUp': snakeDir(0, -1); break;
            case 'ArrowDown': snakeDir(0, 1); break;
            case 'ArrowLeft': snakeDir(-1, 0); break;
            case 'ArrowRight': snakeDir(1, 0); break;
        }
    };
    document.addEventListener('keydown', keyHandler);

    // Cleanup
    return () => {
        if (gameLoop) clearInterval(gameLoop);
        document.removeEventListener('keydown', keyHandler);
    };
}

function initReflex(container) {
    container.innerHTML = `
        <div class="center-flex" id="reflex-box" style="width:100%; height:300px; background:#e74c3c; border-radius:10px; cursor:pointer; display:flex; flex-direction:column; justify-content:center; align-items:center; user-select:none;">
            <h2 id="reflex-msg" style="font-size:2rem;">Tıkla Başla</h2>
            <p id="reflex-sub" style="font-size:1rem;">Kırmızıda bekle, Yeşil olunca tıkla!</p>
        </div>
        <div id="reflex-res" style="margin-top:20px; font-size:1.2rem; font-weight:bold;"></div>
    `;

    const box = document.getElementById('reflex-box');
    const msg = document.getElementById('reflex-msg');
    const sub = document.getElementById('reflex-sub');
    const res = document.getElementById('reflex-res');

    let state = 'start'; // start, wait, click, result
    let startTime = 0;
    let timeout;

    box.onmousedown = box.ontouchstart = (e) => {
        e.preventDefault();
        if (state === 'start' || state === 'result') {
            state = 'wait';
            box.style.background = '#e74c3c'; // Red
            msg.innerText = "Bekle...";
            sub.innerText = "";
            res.innerText = "";

            const delay = 1000 + Math.random() * 3000;
            timeout = setTimeout(() => {
                state = 'click';
                box.style.background = '#2ecc71'; // Green
                msg.innerText = "TIKLA!";
                startTime = Date.now();
            }, delay);
        } else if (state === 'wait') {
            clearTimeout(timeout);
            state = 'result';
            box.style.background = '#3498db'; // Blue
            msg.innerText = "Çok Erken!";
            sub.innerText = "Yeşili beklemen lazım.";
        } else if (state === 'click') {
            const time = Date.now() - startTime;
            state = 'result';
            box.style.background = '#3498db'; // Blue
            msg.innerText = time + " ms";

            let comment = "";
            if (time < 150) comment = "İnanılmaz! ⚡";
            else if (time < 200) comment = "Süper Hız! 🏎️";
            else if (time < 250) comment = "Çok İyi! 🔥";
            else if (time < 300) comment = "İyi 👍";
            else if (time < 400) comment = "Fena Değil 🙂";
            else if (time < 600) comment = "Biraz Yavaş 🐢";
            else if (time < 1200) comment = "Uykulu musun? 😴"; // Use feedback "Not bad" (1200 is very slow though)
            else comment = "Dikkatini topla! ⚠️";

            sub.innerText = comment;
        }
    };
}

function initSpy(container) {
    const locations = [
        "Hastane", "Okul", "Uzay İstasyonu", "Sinema", "Sahil", "Korsan Gemisi",
        "Sirk", "Bank", "Otel", "Denizaltı", "Stadyum", "Restoran", "Kütüphane"
    ];

    let playerCount = 3;
    let spyCount = 1;
    let duration = 5; // Minutes
    let currentPlayer = 0;
    let roles = [];
    let timerInterval;

    // UI Templates
    const screens = {
        setup: () => `
           <div class="center-flex">
               <h3>Ajan (Casus) 🕵️</h3>
               <div style="margin:10px 0;">
                   <label>Oyuncu Sayısı: <span id="spy-p-val">${playerCount}</span></label>
                   <input type="range" min="3" max="10" value="${playerCount}" style="width:100%;" oninput="spyUpd('p', this.value)">
               </div>
               <div style="margin:10px 0;">
                   <label>Ajan Sayısı: <span id="spy-s-val">${spyCount}</span></label>
                   <input type="range" min="1" max="3" value="${spyCount}" style="width:100%;" oninput="spyUpd('s', this.value)">
               </div>
               <div style="margin:10px 0;">
                   <label>Süre (Dk): <span id="spy-t-val">${duration}</span></label>
                   <input type="range" min="1" max="15" value="${duration}" style="width:100%;" oninput="spyUpd('t', this.value)">
               </div>
               <button class="btn" style="background:#2ecc71; margin-top:10px;" onclick="spyStart()">Oyunu Başlat</button>
           </div>
       `,
        pass: () => `
            <div class="center-flex">
                <h3>Sıradaki Oyuncu</h3>
                <h1 style="font-size:4rem;">${currentPlayer + 1}</h1>
                <p>Kartını görmek için tıkla</p>
                <button class="btn" onclick="spyReveal()">GÖSTER 👁️</button>
            </div>
       `,
        card: (role) => `
            <div class="center-flex">
                <h3>Oyuncu ${currentPlayer + 1}</h3>
                <div style="padding:20px; background:#333; border-radius:10px; margin:20px 0; border: 2px solid #555;">
                    <h2 style="color:${role === 'AJAN' ? '#e74c3c' : '#2ecc71'}; font-size:2rem;">${role}</h2>
                    ${role !== 'AJAN' ? '<p style="margin-top:10px;">Göreviniz Ajanı bulmak!</p>' : '<p style="margin-top:10px;">Kimseye Belli Etme!</p>'}
                </div>
                <button class="btn" onclick="spyNext()">GİZLE 🙈</button>
            </div>
       `,
        timer: () => `
            <div class="center-flex">
                <h3>Tartışma Başladı!</h3>
                <div id="spy-timer" style="font-size:4rem; font-weight:bold; margin:20px 0;">${duration}:00</div>
                <p>Ajanı bulmaya çalışın!</p>
                <button class="btn" style="background:#e74c3c;" onclick="spyEnd()">Oyunu Bitir</button>
            </div>
       `
    };

    // Logic Handlers
    window.spyUpd = (type, val) => {
        if (type === 'p') { playerCount = parseInt(val); document.getElementById('spy-p-val').innerText = val; }
        if (type === 's') { spyCount = parseInt(val); document.getElementById('spy-s-val').innerText = val; }
        if (type === 't') { duration = parseInt(val); document.getElementById('spy-t-val').innerText = val; }
    };

    window.spyStart = () => {
        const loc = locations[Math.floor(Math.random() * locations.length)];
        roles = Array(playerCount).fill(loc);
        let spiesSet = 0;
        while (spiesSet < spyCount) {
            const idx = Math.floor(Math.random() * playerCount);
            if (roles[idx] !== 'AJAN') {
                roles[idx] = 'AJAN';
                spiesSet++;
            }
        }
        currentPlayer = 0;
        container.innerHTML = screens.pass();
    };

    window.spyReveal = () => {
        container.innerHTML = screens.card(roles[currentPlayer]);
    };

    window.spyNext = () => {
        currentPlayer++;
        if (currentPlayer >= playerCount) {
            startTimer();
        } else {
            container.innerHTML = screens.pass();
        }
    };

    const startTimer = () => {
        container.innerHTML = screens.timer();
        let seconds = duration * 60;
        const display = document.getElementById('spy-timer');

        if (timerInterval) clearInterval(timerInterval);
        timerInterval = setInterval(() => {
            seconds--;
            const m = Math.floor(seconds / 60);
            const s = seconds % 60;
            if (display) display.innerText = `${m}:${s < 10 ? '0' + s : s}`;

            if (seconds <= 0) {
                clearInterval(timerInterval);
                if (display) display.innerText = "SÜRE BİTTİ!";
                showNotification("Süre Bitti! Ajanı Oylayın.", 'warning');
            }
        }, 1000);
    };

    window.spyEnd = () => {
        if (timerInterval) clearInterval(timerInterval);
        // Show results?
        let summary = "<h3>Roller:</h3><ul style='list-style:none; padding:0;'>";
        roles.forEach((r, i) => {
            summary += `<li>Oyuncu ${i + 1}: <b>${r}</b></li>`;
        });
        summary += "</ul>";
        summary += "<button class='btn' onclick='initSpy(document.getElementById(\"active-game-container\"))'>Yeni Oyun</button>";
        container.innerHTML = `<div class="center-flex">${summary}</div>`;
    };

    // Initial Render
    container.innerHTML = screens.setup();
}


function initMemory(container) {
    const symbols = ['🍎', '🍌', '🍒', '🍇', '🍉', '🍓', '🍑', '🍍'];
    const cards = [...symbols, ...symbols].sort(() => 0.5 - Math.random());

    container.innerHTML = `
        <style>
            .mem-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; width: 300px; margin: 0 auto; }
            .mem-card { height: 70px; background: #34495e; border-radius: 5px; display: flex; justify-content: center; align-items: center; font-size: 2rem; cursor: pointer; color: transparent; user-select: none; }
            .mem-card.flipped { background: #ecf0f1; color: black; }
        </style>
        <div class="center-flex">
            <div class="mem-grid">
                ${cards.map((s, i) => `<div class="mem-card" id="mem-card-${i}" data-idx="${i}" data-symbol="${s}">${s}</div>`).join('')}
            </div>
            <p id="mem-msg" style="margin-top:20px;">Eşleri Bul!</p>
            <button id="mem-restart" class="btn" style="margin-top:10px;">Yeniden</button>
        </div>
    `;

    let flipped = [];
    let lock = false;
    let matched = 0;

    const flipCard = (i, symbol) => {
        const card = document.getElementById(`mem-card-${i}`);
        if (!card || lock || card.classList.contains('flipped') || flipped.some(f => f.i === i)) return;

        card.classList.add('flipped');
        flipped.push({ i, symbol });

        if (flipped.length === 2) {
            lock = true;
            if (flipped[0].symbol === flipped[1].symbol) {
                matched++;
                flipped = [];
                lock = false;
                if (matched === 8) document.getElementById('mem-msg').innerHTML = "Tebrikler! 🎉";
            } else {
                setTimeout(() => {
                    if (document.getElementById(`mem-card-${flipped[0].i}`)) {
                        document.getElementById(`mem-card-${flipped[0].i}`).classList.remove('flipped');
                        document.getElementById(`mem-card-${flipped[1].i}`).classList.remove('flipped');
                    }
                    flipped = [];
                    lock = false;
                }, 1000);
            }
        }
    };

    // Listeners
    container.querySelectorAll('.mem-card').forEach(card => {
        card.onclick = () => flipCard(parseInt(card.dataset.idx), card.dataset.symbol);
    });

    document.getElementById('mem-restart').onclick = () => {
        // Simple re-init by clearing and calling init again via the global map or just recursing if careful
        // Better: just call initMemory(container) again? 
        // We are inside initMemory, so we can't easily recurse cleanly without passing container.
        // Actually, since we are in a closure, we can just re-run the logic? No, easier to rely on the parent or just empty and re-fill.
        // Simplified: trigger the global openGame('memory') logic or just re-call initMemory(container) if it was globally defined.
        // Since initMemory is defined in the outer scope, we can call it.
        initMemory(container);
    };
}
function initRPS(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div style="font-size: 4rem; margin-bottom: 20px;">✊ ✋ ✌️</div>
            <div id="rps-result" style="font-size: 1.5rem; margin-bottom: 20px; min-height: 30px;">Seçimini yap:</div>
            <div style="display:flex; gap:10px;">
                <button class="btn rps-btn" data-move="rock" style="background:#34495e;">✊ Taş</button>
                <button class="btn rps-btn" data-move="paper" style="background:#95a5a6;">✋ Kağıt</button>
                <button class="btn rps-btn" data-move="scissors" style="background:#e67e22;">✌️ Makas</button>
            </div>
        </div>
    `;

    const playRPS = (playerMove) => {
        const moves = ['rock', 'paper', 'scissors'];
        const compMove = moves[Math.floor(Math.random() * 3)];
        const resEl = document.getElementById('rps-result');

        const icons = { rock: '✊', paper: '✋', scissors: '✌️' };

        let result = '';
        if (playerMove === compMove) {
            result = 'Berabere!';
            resEl.style.color = '#fff';
        } else if (
            (playerMove === 'rock' && compMove === 'scissors') ||
            (playerMove === 'paper' && compMove === 'rock') ||
            (playerMove === 'scissors' && compMove === 'paper')
        ) {
            result = 'Kazandın! 🎉';
            resEl.style.color = '#2ecc71';
        } else {
            result = 'Kaybettin! 💀';
            resEl.style.color = '#e74c3c';
        }

        resEl.innerHTML = `Sen: ${icons[playerMove]} - PC: ${icons[compMove]} <br> ${result}`;
    };

    container.querySelectorAll('.rps-btn').forEach(btn => {
        btn.onclick = () => playRPS(btn.dataset.move);
    });
}


function initPiano(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div class="piano-keys" style="display: flex; gap: 4px;">
                ${['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(n =>
        `<div class="key white" data-note="${n}" 
            onmousedown="handlePianoDown('${n}')" 
            onmouseup="handlePianoUp('${n}')" 
            onmouseenter="handlePianoEnter('${n}')"
            onmouseleave="handlePianoLeave('${n}')"
            ontouchstart="playNote('${n}')" 
            ontouchend="stopNote('${n}')" 
            ontouchcancel="stopNote('${n}')">${n}</div>`
    ).join('')}
            </div>
            <p style="margin-top:20px;">Tuşlara bas veya sürükle</p>
        </div>
        <style>
            .key { width: 45px; height: 160px; background: white; color: black; border-radius: 0 0 8px 8px; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 15px; cursor: pointer; user-select: none; border: 1px solid #ccc; font-weight: bold; }
            .key:active, .key.active { background: #ccc; transform: translateY(2px); }
        </style>
    `;

    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const activeOscillators = {};

    const noteFrequencies = {
        'C': 261.63, 'D': 293.66, 'E': 329.63, 'F': 349.23,
        'G': 392.00, 'A': 440.00, 'B': 493.88
    };

    window.playNote = (noteName) => {
        const freq = noteFrequencies[noteName];
        if (!freq || activeOscillators[noteName]) return;

        if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.type = 'sine';

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        gain.gain.setValueAtTime(0.1, ctx.currentTime);

        activeOscillators[noteName] = { osc, gain };

        const btn = container.querySelector(`[data-note="${noteName}"]`);
        if (btn) btn.classList.add('active');
    };

    window.stopNote = (noteName) => {
        if (!activeOscillators[noteName]) return;

        const { osc, gain } = activeOscillators[noteName];

        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1);
        osc.stop(ctx.currentTime + 0.1);

        delete activeOscillators[noteName];

        const btn = container.querySelector(`[data-note="${noteName}"]`);
        if (btn) btn.classList.remove('active');
    };

    window.isPianoMouseDown = false;

    window.handlePianoDown = (n) => {
        window.isPianoMouseDown = true;
        playNote(n);
    };

    window.handlePianoUp = (n) => {
        window.isPianoMouseDown = false;
        stopNote(n);
    };

    window.handlePianoEnter = (n) => {
        if (window.isPianoMouseDown) playNote(n);
    };

    window.handlePianoLeave = (n) => {
        stopNote(n);
    };

    // Global listener to catch mouseup outside of keys
    const globalMouseUp = () => { window.isPianoMouseDown = false; };
    window.addEventListener('mouseup', globalMouseUp);

    return () => {
        Object.keys(activeOscillators).forEach(k => stopNote(k));
        window.removeEventListener('mouseup', globalMouseUp);
        ctx.close();
    };
}


function initGuess(container) {
    container.innerHTML = `
        <div class="center-flex">
            <h3>1-100 Arası Sayı Tut</h3>
            <input type="number" id="guess-in" style="padding:10px; font-size:1.2rem; width:100px; text-align:center; margin:10px 0; border-radius:5px; border:none;">
            <button id="guess-btn" class="btn">Tahmin Et</button>
            <div id="guess-res" style="margin-top:15px; font-weight:bold;"></div>
            <button id="guess-reset" class="btn" style="background:#555; margin-top:10px;">Yeniden</button>
        </div>
    `;

    let target = Math.floor(Math.random() * 100) + 1;
    let attempts = 0;

    const checkGuess = () => {
        const val = parseInt(document.getElementById('guess-in').value);
        const res = document.getElementById('guess-res');
        if (!val) return;
        attempts++;

        if (val === target) {
            res.innerHTML = `<span style="color:#2ecc71">Tebrikler! ${attempts}. denemede buldun.</span>`;
        } else if (val < target) {
            res.innerHTML = `<span style="color:#f1c40f">Daha BÜYÜK bir sayı gir via.</span>`;
        } else {
            res.innerHTML = `<span style="color:#e74c3c">Daha KÜÇÜK bir sayı gir.</span>`;
        }
    };

    const resetGuess = () => {
        target = Math.floor(Math.random() * 100) + 1;
        attempts = 0;
        document.getElementById('guess-in').value = '';
        document.getElementById('guess-res').innerText = '';
    };

    document.getElementById('guess-btn').onclick = checkGuess;
    document.getElementById('guess-reset').onclick = resetGuess;
}


function initRiddles(container) {
    const allRiddles = [
        { q: "Bilgi verir, ağzı yok. Nedir?", a: "Kitap" },
        { q: "Daha çok alırsan, arkanda daha çok bırakırsın. Nedir?", a: "Ayak izi" },
        { q: "Sadece kırıldığında işe yarayan şey nedir?", a: "Yumurta" },
        { q: "Hangi ayda 28 gün vardır?", a: "Hepsinde" },
        { q: "Geceleri gelir, sabahları gider. Nedir?", a: "Yıldız" },
        { q: "Adım var ama soyadım yok. Gölgem var ama etim yok. Nedir?", a: "Bulut" },
        { q: "Kolu var, bacağı yok. Dikdörtgeni var, karesi yok. Nedir?", a: "Gömlek" },
        { q: "Yer altında sakallı dede.", a: "Pırasa" },
        { q: "Bir küçücük fıçıcık, içi dolu turşucuk.", a: "Limon" },
        { q: "Çarşıdan aldım bir tane, eve geldim bin tane.", a: "Nar" },
        { q: "Uzaktan baktım hiç yok, yakından baktım pek çok.", a: "Karınca" },
        { q: "Ben giderim o gider, göğsümde tık tık eder.", a: "Kalp" },
        { q: "Kanadı var uçamaz, ağzı var konuşamaz, canı var ölmez.", a: "Balık" },
        { q: "En çok kardeşi olan meyve hangisidir?", a: "Üzüm" },
        { q: "Zenginin elinde, fakirin dilinde. Nedir?", a: "Para" },
        { q: "Gündüz her yeri görür, gece kör olur. Nedir?", a: "Güneş" },
        { q: "Dışı var içi yok, dayısı var halası yok. Nedir?", a: "Sigara" },
        { q: "Kapağı var açılmaz, içi var okunmaz. Nedir?", a: "Mezar" },
        { q: "Suyu var balığı yok, yolu var insanı yok.", a: "Harita" }
    ];

    // Shuffle
    const riddles = [...allRiddles].sort(() => 0.5 - Math.random());
    let current = 0;

    const render = () => {
        // Loop if finished or just show "Bitti"
        if (current >= riddles.length) {
            container.innerHTML = `
                <div class="center-flex">
                    <h3>Bilmeceler Bitti! 🎉</h3>
                    <p>Tüm bilmeceleri çözdün.</p>
                    <button class="btn" onclick="initRiddles(document.getElementById('active-game-container'))">Yeniden Başla</button>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="center-flex">
                <div style="background:rgba(255,255,255,0.1); padding:20px; border-radius:10px; width:100%; max-width:400px;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
                        <span style="color:#aaa;">Soru ${current + 1}/${riddles.length}</span>
                        <span style="color:#aaa;">Puan: ${current * 10}</span>
                    </div>
                    <h3 style="color:#fab1a0; margin-bottom:20px;">Bilmece</h3>
                    <p style="font-size:1.2rem; margin-bottom:30px; min-height:60px;">${riddles[current].q}</p>
                    
                    <div id="riddle-ans" style="display:none; margin-bottom:20px; padding:10px; background:rgba(46, 204, 113, 0.2); border-radius:5px;">
                        <span style="color:#2ecc71; font-weight:bold; font-size:1.2rem;">${riddles[current].a}</span>
                    </div>
                    
                    <div style="display:flex; gap:10px; justify-content:center;">
                        <button id="show-ans" class="btn" style="background:#e67e22;">Cevabı Gör</button>
                        <button id="next-riddle" class="btn" style="background:#6c5ce7;">Sıradaki</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('show-ans').onclick = () => {
            const ans = document.getElementById('riddle-ans');
            if (ans.style.display === 'none') {
                ans.style.display = 'block';
                // User 'gave up' effectively, maybe no points? But keeping it simple.
            }
        };

        document.getElementById('next-riddle').onclick = () => {
            current++;
            render();
        };
    };

    render();
}


function initDice(container) {
    container.innerHTML = `
        <div class="center-flex" style="height: 100%;">
            <div id="dice-cube" style="font-size: 6rem; transition: transform 0.5s;">🎲</div>
            <div id="dice-val" style="font-size: 2rem; font-weight: bold; margin-top: 20px;">Sonuç: -</div>
            <button id="dice-roll" class="btn">Zar At</button>
        </div>
    `;

    const rollDice = () => {
        const diceEl = document.getElementById('dice-cube');
        const valEl = document.getElementById('dice-val');

        // Random rotation
        const deg = 360 + Math.floor(Math.random() * 360);
        diceEl.style.transform = `rotate(${deg}deg) scale(1.2)`;

        setTimeout(() => {
            if (!document.getElementById('dice-cube')) return;
            diceEl.style.transform = `rotate(0deg) scale(1)`;
            const roll = Math.floor(Math.random() * 6) + 1;
            // Unicode dice faces
            const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
            diceEl.innerText = faces[roll - 1];
            valEl.innerText = `Sonuç: ${roll}`;
        }, 500);
    };

    document.getElementById('dice-roll').onclick = rollDice;
}

function initCoin(container) {
    container.innerHTML = `
        <div class="center-flex" style="height: 100%;">
            <div id="coin-circle" style="width: 100px; height: 100px; background: gold; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 2rem; font-weight: bold; color: #b78900; box-shadow: 0 5px 15px rgba(0,0,0,0.3); transition: transform 1s;">?</div>
            <div id="coin-res" style="margin-top:20px; font-size: 1.5rem;">Yazı mı Tura mı?</div>
            <div style="display:flex; gap:10px;">
                <button id="coin-flip" class="btn">At Bakalım</button>
            </div>
        </div>
    `;

    const flipCoin = () => {
        const coin = document.getElementById('coin-circle');
        const res = document.getElementById('coin-res');

        coin.style.transform = 'rotateY(720deg) scale(1.5)';

        setTimeout(() => {
            if (!document.getElementById('coin-circle')) return;
            const isHeads = Math.random() > 0.5;
            coin.style.transform = 'rotateY(0deg) scale(1)';
            coin.innerText = isHeads ? 'T' : 'Y';
            res.innerText = isHeads ? 'TURA' : 'YAZI';
        }, 1000);
    };

    document.getElementById('coin-flip').onclick = flipCoin;
}

function initCalc(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div style="background:#222; padding:20px; border-radius:15px; width:280px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
                <div id="calc-display" style="background:#333; color:#fff; padding:15px; font-size:2rem; text-align:right; border-radius:10px; margin-bottom:15px; min-height:60px; word-break:break-all;">0</div>
                <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px;">
                    <button class="btn calc-op" data-op="7">7</button>
                    <button class="btn calc-op" data-op="8">8</button>
                    <button class="btn calc-op" data-op="9">9</button>
                    <button class="btn calc-op" data-op="/" style="background:#f39c12;">÷</button>
                    
                    <button class="btn calc-op" data-op="4">4</button>
                    <button class="btn calc-op" data-op="5">5</button>
                    <button class="btn calc-op" data-op="6">6</button>
                    <button class="btn calc-op" data-op="*" style="background:#f39c12;">×</button>
                    
                    <button class="btn calc-op" data-op="1">1</button>
                    <button class="btn calc-op" data-op="2">2</button>
                    <button class="btn calc-op" data-op="3">3</button>
                    <button class="btn calc-op" data-op="-" style="background:#f39c12;">-</button>
                    
                    <button class="btn calc-op" data-op="0">0</button>
                    <button id="calc-back" class="btn" style="background:#e74c3c;"><i class="fas fa-backspace"></i></button>
                    <button id="calc-eq" class="btn" style="background:#2ecc71;">=</button>
                    <button class="btn calc-op" data-op="+" style="background:#f39c12;">+</button>
                </div>
                <button id="calc-clear" class="btn" style="width:100%; margin-top:10px; background:#95a5a6;">Temizle</button>
            </div>
        </div>
    `;

    const display = document.getElementById('calc-display');
    let expr = "";

    const updateDisplay = () => {
        display.innerText = expr || "0";
    };

    const calcOp = (op) => {
        expr += op;
        updateDisplay();
    };

    const calcRes = () => {
        expr = "";
        updateDisplay();
    };

    const calcEq = () => {
        try {
            expr = eval(expr).toString();
            updateDisplay();
        } catch (e) {
            display.innerText = "Error";
            expr = "";
        }
    };

    const calcBack = () => {
        expr = expr.slice(0, -1);
        updateDisplay();
    };

    container.querySelectorAll('.calc-op').forEach(btn => {
        btn.onclick = () => calcOp(btn.dataset.op);
    });
    document.getElementById('calc-clear').onclick = calcRes;
    document.getElementById('calc-eq').onclick = calcEq;
    document.getElementById('calc-back').onclick = calcBack;
}
function initStopwatch(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div id="sw-time" style="font-size: 4rem; font-weight: bold; font-variant-numeric: tabular-nums;">00:00:00</div>
            <div style="display:flex; gap:10px;">
                <button id="sw-start" class="btn">Başlat</button>
                <button id="sw-stop" class="btn" style="background:#e74c3c;">Durdur</button>
                <button id="sw-reset" class="btn" style="background:#95a5a6;">Sıfırla</button>
            </div>
        </div>
    `;

    let startTime;
    let interval;
    let elapsed = 0;

    function formatTime(ms) {
        const d = new Date(ms);
        const m = d.getUTCMinutes().toString().padStart(2, '0');
        const s = d.getUTCSeconds().toString().padStart(2, '0');
        const cs = Math.floor(d.getUTCMilliseconds() / 10).toString().padStart(2, '0');
        return `${m}:${s}:${cs}`;
    }

    const startSW = () => {
        if (interval) return;
        startTime = Date.now() - elapsed;
        interval = setInterval(() => {
            elapsed = Date.now() - startTime;
            const el = document.getElementById('sw-time');
            if (el) el.innerText = formatTime(elapsed);
        }, 30);
    };

    const stopSW = () => {
        if (interval) clearInterval(interval);
        interval = null;
    };

    const resetSW = () => {
        stopSW();
        elapsed = 0;
        const el = document.getElementById('sw-time');
        if (el) el.innerText = '00:00:00';
    };

    // Listeners
    document.getElementById('sw-start').onclick = startSW;
    document.getElementById('sw-stop').onclick = stopSW;
    document.getElementById('sw-reset').onclick = resetSW;

    // Cleanup
    return () => {
        if (interval) clearInterval(interval);
    };
}




function initSimon(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div style="margin-bottom:20px; font-size:1.5rem;">Skor: <span id="simon-score">0</span></div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; width:200px; height:200px;">
                <div id="simon-0" class="simon-btn" style="background: #ff7675; border-radius: 100% 0 0 0;" data-id="0"></div>
                <div id="simon-1" class="simon-btn" style="background: #74b9ff; border-radius: 0 100% 0 0;" data-id="1"></div>
                <div id="simon-2" class="simon-btn" style="background: #55efc4; border-radius: 0 0 0 100;" data-id="2"></div>
                <div id="simon-3" class="simon-btn" style="background: #ffeaa7; border-radius: 0 0 100% 0;" data-id="3"></div>
            </div>
            <div id="simon-msg" style="margin-top:20px; height:20px; color:#aaa;">Başlamak için butona bas</div>
            <button id="simon-start" class="btn">Başla</button>
        </div>
        <style>
            .simon-btn { width:100%; height:100%; opacity:0.6; cursor:pointer; }
            .simon-btn:active, .simon-btn.active { opacity:1; transform:scale(0.95); }
        </style>
    `;

    let sequence = [];
    let playerSequence = [];
    let level = 0;
    let turn = 'computer';
    let simonInterval;

    const startSimon = () => {
        sequence = [];
        playerSequence = [];
        level = 0;
        document.getElementById('simon-score').innerText = 0;
        document.getElementById('simon-msg').innerText = 'İzle...';
        nextLevel();
    };

    function nextLevel() {
        level++;
        playerSequence = [];
        turn = 'computer';
        const sc = document.getElementById('simon-score');
        const ms = document.getElementById('simon-msg');
        if (sc) sc.innerText = level;
        if (ms) ms.innerText = 'İzle...';

        const nextColor = Math.floor(Math.random() * 4);
        sequence.push(nextColor);

        playSequence();
    }

    function playSequence() {
        let i = 0;
        if (simonInterval) clearInterval(simonInterval);

        simonInterval = setInterval(() => {
            if (i >= sequence.length) {
                clearInterval(simonInterval);
                turn = 'player';
                const ms = document.getElementById('simon-msg');
                if (ms) ms.innerText = 'Sıra sende!';
                return;
            }
            flash(sequence[i]);
            i++;
        }, 800);
    }

    function flash(idx) {
        const btn = document.getElementById(`simon-${idx}`);
        if (!btn) return;
        btn.classList.add('active');
        setTimeout(() => btn.classList.remove('active'), 400);
    }

    const handleSimon = (e) => {
        if (turn !== 'player') return;
        const idx = parseInt(e.target.dataset.id);

        flash(idx);
        playerSequence.push(idx);

        if (playerSequence[playerSequence.length - 1] !== sequence[playerSequence.length - 1]) {
            document.getElementById('simon-msg').innerText = 'Hata! Oyun Bitti.';
            turn = 'over';
            return;
        }

        if (playerSequence.length === sequence.length) {
            turn = 'computer';
            document.getElementById('simon-msg').innerText = 'Doğru! Bekle...';
            setTimeout(nextLevel, 1000);
        }
    };

    document.getElementById('simon-start').onclick = startSimon;
    document.querySelectorAll('.simon-btn').forEach(btn => btn.onclick = handleSimon);

    return () => {
        if (simonInterval) clearInterval(simonInterval);
    };
}




function initHangman(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div id="hang-gallows" style="font-family: monospace; white-space: pre; font-size: 14px; line-height: 14px; background: #222; padding: 10px; border-radius: 5px; margin-bottom: 20px; width: 150px; height: 120px; display: flex; align-items: center; justify-content: center; overflow: hidden;"></div>
            <div id="hang-cat" style="color: #fab1a0; font-size: 0.9rem; margin-bottom: 5px; font-style: italic;"></div>
            <div id="hang-word" style="font-size: 2rem; letter-spacing: 5px; font-weight: bold; margin-bottom: 20px;">_ _ _ _</div>
            <div id="hang-keyboard" style="display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; max-width: 350px;"></div>
            <div id="hang-msg" style="margin-top: 15px; color: #aaa; height: 20px;"></div>
            <button class="btn" onclick="startHangman()">Yeni Kelime</button>
        </div>
    `;

    const data = [
        { word: 'İSTANBUL', cat: 'Şehir' }, { word: 'ANKARA', cat: 'Şehir' }, { word: 'İZMİR', cat: 'Şehir' },
        { word: 'BURSA', cat: 'Şehir' }, { word: 'ADANA', cat: 'Şehir' }, { word: 'KÖPEK', cat: 'Hayvan' },
        { word: 'ASLAN', cat: 'Hayvan' }, { word: 'KAPLAN', cat: 'Hayvan' }, { word: 'ZÜRAFA', cat: 'Hayvan' },
        { word: 'TİMSAH', cat: 'Hayvan' }, { word: 'ÇİÇEK', cat: 'Doğa' }, { word: 'AĞAÇ', cat: 'Doğa' },
        { word: 'GÜNEŞ', cat: 'Doğa' }, { word: 'DENİZ', cat: 'Doğa' }, { word: 'TELEFON', cat: 'Eşya' },
        { word: 'BİLGİSAYAR', cat: 'Teknoloji' }, { word: 'KLAVYE', cat: 'Eşya' }, { word: 'MOUSE', cat: 'Eşya' }
    ];

    let selected = {};
    let guessed = [];
    let mistakes = 0;
    const maxMistakes = 6;

    const gallows = [
        `\n\n\n\n\n_____`,
        `\n |\n |\n |\n |\n_____`,
        ` ______\n |\n |\n |\n |\n_____`,
        ` ______\n |    |\n |\n |\n |\n_____`,
        ` ______\n |    |\n |    O\n |\n |\n_____`,
        ` ______\n |    |\n |    O\n |   /|\\\n |\n_____`,
        ` ______\n |    |\n |    O\n |   /|\\\n |   / \\\n_____`
    ];

    window.startHangman = () => {
        selected = data[Math.floor(Math.random() * data.length)];
        guessed = [];
        mistakes = 0;
        document.getElementById('hang-msg').innerText = '';
        document.getElementById('hang-cat').innerText = `İpucu: ${selected.cat}`;
        updateDisplay();
        createKeyboard();
    };

    function updateDisplay() {
        document.getElementById('hang-gallows').innerText = gallows[mistakes];

        const displayWord = selected.word.split('').map(char => guessed.includes(char) ? char : '_').join(' ');
        document.getElementById('hang-word').innerText = displayWord;

        if (!displayWord.includes('_')) {
            document.getElementById('hang-msg').innerText = 'Kazandın! 🎉';
            disableKeyboard();
        } else if (mistakes >= maxMistakes) {
            document.getElementById('hang-msg').innerText = 'Kaybettin! Kelime: ' + selected.word;
            document.getElementById('hang-word').innerText = selected.word.split('').join(' ');
            disableKeyboard();
        }
    }

    function createKeyboard() {
        const keyboard = document.getElementById('hang-keyboard');
        keyboard.innerHTML = '';
        'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'.split('').forEach(char => {
            const btn = document.createElement('button');
            btn.innerText = char;
            btn.style.cssText = "padding: 8px 12px; border: none; background: #444; color: white; border-radius: 4px; cursor: pointer; font-size: 1rem;";
            btn.onclick = () => handleGuess(char, btn);
            keyboard.appendChild(btn);
        });
    }

    function handleGuess(char, btn) {
        if (guessed.includes(char) || mistakes >= maxMistakes) return;

        guessed.push(char);
        btn.disabled = true;

        if (selected.word.includes(char)) {
            btn.style.background = '#2ecc71';
        } else {
            btn.style.background = '#e74c3c';
            mistakes++;
        }
        updateDisplay();
    }

    function disableKeyboard() {
        const btns = document.getElementById('hang-keyboard').querySelectorAll('button');
        btns.forEach(b => b.disabled = true);
    }

    window.startHangman();
}

function init2048(container) {
    container.innerHTML = `
        <style>
            .grid-2048 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; background: #bbada0; padding: 10px; border-radius: 6px; width: 280px; height: 280px; position: relative; }
            .cell-2048 { background: #cdc1b4; border-radius: 3px; width: 57.5px; height: 57.5px; display: flex; justify-content: center; align-items: center; font-size: 24px; font-weight: bold; color: #776e65; }
            .tile-2 { background: #eee4da; }
            .tile-4 { background: #ede0c8; }
            .tile-8 { background: #f2b179; color: #f9f6f2; }
            .tile-16 { background: #f59563; color: #f9f6f2; }
            .tile-32 { background: #f67c5f; color: #f9f6f2; }
            .tile-64 { background: #f65e3b; color: #f9f6f2; }
            .tile-128 { background: #edcf72; color: #f9f9f2; font-size: 20px; }
            .tile-256 { background: #edcc61; color: #f9f6f2; font-size: 20px; }
            .tile-1024 { background: #edc53f; color: #f9f6f2; font-size: 16px; }
            .tile-2048 { background: #edc22e; color: #f9f6f2; font-size: 16px; }
        </style>
        <div class="center-flex">
             <div style="font-size: 1.5rem; font-weight: bold; color: #776e65; background: #bbada0; padding: 5px 15px; border-radius: 5px; margin-bottom: 10px; color: white;">Skor: <span id="score-2048">0</span></div>
            <div class="grid-2048" id="grid-2048"></div>
            <div style="margin-top: 15px; font-size: 0.9rem; color: #aaa;">Yön tuşları veya kaydır</div>
            <button id="start-2048" class="btn">Yeniden Başlat</button>
        </div>
    `;

    let board = [];
    let score = 0;

    function addNewTile() {
        let empty = [];
        board.forEach((val, i) => { if (val === 0) empty.push(i); });
        if (empty.length === 0) return;
        const idx = empty[Math.floor(Math.random() * empty.length)];
        board[idx] = Math.random() < 0.9 ? 2 : 4;
    }

    function drawBoard() {
        const grid = document.getElementById('grid-2048');
        if (!grid) return;
        grid.innerHTML = '';
        board.forEach(val => {
            const cell = document.createElement('div');
            cell.className = 'cell-2048';
            if (val > 0) {
                cell.classList.add(`tile-${val}`);
                cell.innerText = val;
            }
            grid.appendChild(cell);
        });
        document.getElementById('score-2048').innerText = score;
    }

    function slide(row) {
        let arr = row.filter(val => val);
        for (let i = 0; i < arr.length - 1; i++) {
            if (arr[i] === arr[i + 1]) {
                arr[i] *= 2;
                score += arr[i];
                arr[i + 1] = 0;
            }
        }
        arr = arr.filter(val => val);
        while (arr.length < 4) arr.push(0);
        return arr;
    }

    function move(dir) {
        let moved = false;
        const size = 4;

        if (dir === 3) { // Left
            for (let r = 0; r < size; r++) {
                let row = board.slice(r * size, r * size + size);
                let newRow = slide(row);
                if (newRow.join(',') !== row.join(',')) moved = true;
                for (let c = 0; c < size; c++) board[r * size + c] = newRow[c];
            }
        } else if (dir === 1) { // Right
            for (let r = 0; r < size; r++) {
                let row = board.slice(r * size, r * size + size).reverse();
                let newRow = slide(row).reverse();
                if (newRow.join(',') !== row.join(',')) moved = true;
                for (let c = 0; c < size; c++) board[r * size + c] = newRow[c];
            }
        } else if (dir === 0) { // Up
            for (let c = 0; c < size; c++) {
                let col = [board[c], board[c + size], board[c + size * 2], board[c + size * 3]];
                let newCol = slide(col);
                if (newCol.join(',') !== col.join(',')) moved = true;
                for (let r = 0; r < size; r++) board[r * size + c] = newCol[r];
            }
        } else if (dir === 2) { // Down
            for (let c = 0; c < size; c++) {
                let col = [board[c], board[c + size], board[c + size * 2], board[c + size * 3]].reverse();
                let newCol = slide(col).reverse();
                if (newCol.join(',') !== col.join(',')) moved = true;
                for (let r = 0; r < size; r++) board[r * size + c] = newCol[r];
            }
        }

        if (moved) {
            addNewTile();
            drawBoard();
        }
    }

    const start2048 = () => {
        board = Array(16).fill(0);
        score = 0;
        addNewTile();
        addNewTile();
        drawBoard();
    };

    const keyHandler = (e) => {
        if (!document.getElementById('grid-2048')) return;
        switch (e.key) {
            case 'ArrowUp': move(0); break;
            case 'ArrowRight': move(1); break;
            case 'ArrowDown': move(2); break;
            case 'ArrowLeft': move(3); break;
        }
    };

    const setupInput = () => {
        let tx, ty;
        const grid = document.getElementById('grid-2048');
        if (!grid) return;

        grid.ontouchstart = (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; e.preventDefault(); };
        grid.ontouchend = (e) => {
            let dx = e.changedTouches[0].clientX - tx;
            let dy = e.changedTouches[0].clientY - ty;
            if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : 3);
            else move(dy > 0 ? 2 : 0);
        };
    };

    // Listeners
    document.getElementById('start-2048').onclick = start2048;
    document.addEventListener('keydown', keyHandler);

    start2048();
    setupInput();

    // Cleanup
    return () => {
        document.removeEventListener('keydown', keyHandler);
    };
}
function initFlappy(container) {
    container.innerHTML = `
        <div id="flappy-game-area" class="center-flex" style="position:relative; width: 320px; height: 480px; overflow:hidden; border:2px solid skyblue; background: #70c5ce; margin: 0 auto; border-radius:10px;">
            <div id="bird" style="position:absolute; width:30px; height:30px; background:yellow; border-radius:50%; top:200px; left:50px; border:2px solid black;"></div>
            <div id="flappy-score" style="position:absolute; top:20px; left:20px; font-size:2rem; font-weight:bold; color:white; z-index:10;">0</div>
            <div id="flappy-msg" style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); text-align:center; display:none; z-index:20;">
                <h2 style="font-size:2rem; color:white; text-shadow: 2px 2px 0 #000;">GAME OVER</h2>
                <button id="flappy-restart" class="btn">Yeniden</button>
            </div>
            <p style="position:absolute; bottom:10px; width:100%; text-align:center; color:white;">Ekrana Tıkla / SPACE</p>
        </div>
    `;

    let birdY = 200;
    let velocity = 0;
    let gravity = 0.5;
    let jump = -8;
    let pipeX = 320;
    let pipeGap = 120;
    let pipeTopHeight = 150;
    let score = 0;
    let gameRun = true;
    let loop;

    const birdEl = document.getElementById('bird');
    const scoreEl = document.getElementById('flappy-score');
    const gameArea = document.getElementById('flappy-game-area');

    // Create Pipe Elements
    const pipeTop = document.createElement('div');
    pipeTop.style.cssText = "position:absolute; top:0; width:50px; background:green; border:2px solid black;";
    gameArea.appendChild(pipeTop);

    const pipeBot = document.createElement('div');
    pipeBot.style.cssText = "position:absolute; bottom:0; width:50px; background:green; border:2px solid black;";
    gameArea.appendChild(pipeBot);

    const flap = () => {
        if (!gameRun) return;
        velocity = jump;
    };

    const startFlappy = (e) => {
        if (e) e.stopPropagation();
        birdY = 200;
        velocity = 0;
        pipeX = 320;
        score = 0;
        gameRun = true;
        document.getElementById('flappy-msg').style.display = 'none';
        scoreEl.innerText = 0;
        if (loop) clearInterval(loop);
        loop = setInterval(update, 20);
    };

    function update() {
        if (!gameRun) return;

        if (!document.getElementById('flappy-game-area')) {
            clearInterval(loop);
            return;
        }

        // Physics
        velocity += gravity;
        birdY += velocity;
        birdEl.style.top = birdY + 'px';

        // Pipe Movement
        pipeX -= 3;
        if (pipeX < -50) {
            pipeX = 320;
            pipeTopHeight = Math.floor(Math.random() * 200) + 50;
            score++;
            scoreEl.innerText = score;
        }

        pipeTop.style.left = pipeX + 'px';
        pipeTop.style.height = pipeTopHeight + 'px';

        pipeBot.style.left = pipeX + 'px';
        pipeBot.style.height = (480 - pipeTopHeight - pipeGap) + 'px';

        // Collision
        if (birdY > 450 || birdY < 0 ||
            (pipeX < 80 && pipeX > 0 && (birdY < pipeTopHeight || birdY > pipeTopHeight + pipeGap))) {
            gameOver();
        }
    }

    function gameOver() {
        gameRun = false;
        document.getElementById('flappy-msg').style.display = 'block';
        clearInterval(loop);
    }

    // Event Listeners
    gameArea.onclick = flap;
    document.getElementById('flappy-restart').onclick = startFlappy;

    const keyHandler = (e) => {
        if (e.code === 'Space') {
            flap();
            e.preventDefault();
        }
    };
    document.addEventListener('keydown', keyHandler);

    // Initial Start
    startFlappy();

    // Cleanup
    return () => {
        if (loop) clearInterval(loop);
        document.removeEventListener('keydown', keyHandler);
    };
}

function initWhac(container) {
    container.innerHTML = `
        <style>
            .hole { width: 80px; height: 80px; background: #654321; border-radius: 50%; position: relative; overflow: hidden; margin: 10px; }
            .mole { width: 60px; height: 60px; background: #f1c40f; border-radius: 50%; position: absolute; top: 100%; left: 10px; transition: top 0.2s; border: 3px solid #f39c12; cursor: pointer; }
            .mole::after { content: '👀'; position: absolute; top: 10px; left: 14px; font-size: 24px; }
            .mole.up { top: 10px; }
            .grid-whac { display: flex; flex-wrap: wrap; justify-content: center; max-width: 320px; }
        </style>
        <div class="center-flex">
            <h2 id="whac-score">Skor: 0</h2>
            <div class="grid-whac">
                ${[0, 1, 2, 3, 4, 5].map(i => `
                    <div class="hole">
                        <div class="mole" id="mole-${i}" data-index="${i}"></div>
                    </div>
                `).join('')}
            </div>
            <button id="whac-start" class="btn">Başla</button>
        </div>
    `;

    let score = 0;
    let timeUp = false;
    let scoreBoard = document.getElementById('whac-score');
    let lastHole;
    let peepTimer;
    let gameTimer;

    function randomTime(min, max) {
        return Math.round(Math.random() * (max - min) + min);
    }

    function randomHole(moles) {
        const idx = Math.floor(Math.random() * moles.length);
        const mole = moles[idx];
        if (mole === lastHole) return randomHole(moles);
        lastHole = mole;
        return mole;
    }

    function peep() {
        if (timeUp) return;
        const moles = document.querySelectorAll('.mole');
        if (!moles.length) return;

        const time = randomTime(400, 1000); // speed
        const mole = randomHole(moles);
        mole.classList.add('up');

        peepTimer = setTimeout(() => {
            if (!document.getElementById('whac-score')) return;
            mole.classList.remove('up');
            if (!timeUp) peep();
        }, time);
    }

    const startWhac = () => {
        scoreBoard = document.getElementById('whac-score');
        scoreBoard.textContent = 'Skor: 0';
        score = 0;
        timeUp = false;
        peep();

        if (gameTimer) clearTimeout(gameTimer);
        gameTimer = setTimeout(() => {
            timeUp = true;
            if (scoreBoard) scoreBoard.textContent = 'Bitti! Skor: ' + score;
        }, 15000); // 15 sec game
    };

    const bonk = (e) => {
        const mole = e.target;
        if (!mole.classList.contains('up')) return;
        // Trusted event check not strictly needed for this simple game but good practice
        // if(!e.isTrusted) return; 
        score++;
        mole.classList.remove('up');
        scoreBoard.textContent = 'Skor: ' + score;
    };

    // Event Listeners
    document.getElementById('whac-start').onclick = startWhac;
    document.querySelectorAll('.mole').forEach(mole => mole.onclick = bonk);

    // Cleanup
    return () => {
        timeUp = true;
        if (peepTimer) clearTimeout(peepTimer);
        if (gameTimer) clearTimeout(gameTimer);
    };
}

function initMinesweeper(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div style="font-size: 1.5rem; margin-bottom: 10px;">💣: <span id="mine-count">10</span></div>
            <div id="mine-grid" style="display: grid; grid-template-columns: repeat(8, 30px); gap: 2px; background: #999; padding: 5px; border-radius: 5px;"></div>
            <button id="mine-restart" class="btn" style="margin-top: 15px;">Yeniden</button>
            <div id="mine-msg" style="margin-top: 10px; font-weight: bold; min-height: 20px;"></div>
        </div>
    `;

    const size = 8;
    const bombCount = 10;
    let grid = [];
    let gameOver = false;

    const startGameMine = () => {
        const gridEl = document.getElementById('mine-grid');
        const msgEl = document.getElementById('mine-msg');
        if (!gridEl) return;

        gridEl.innerHTML = '';
        msgEl.innerText = '';
        gameOver = false;
        grid = Array(size * size).fill(0);

        // Place bombs
        let bombs = 0;
        while (bombs < bombCount) {
            const idx = Math.floor(Math.random() * (size * size));
            if (grid[idx] !== 'B') {
                grid[idx] = 'B';
                bombs++;
            }
        }

        // Calculate numbers
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] === 'B') continue;
            let count = 0;
            const r = Math.floor(i / size);
            const c = i % size;

            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                        if (grid[nr * size + nc] === 'B') count++;
                    }
                }
            }
            grid[i] = count;
        }

        // Render Grid
        grid.forEach((val, i) => {
            const cell = document.createElement('div');
            cell.style.width = '30px';
            cell.style.height = '30px';
            cell.style.background = '#ccc';
            cell.style.border = '1px solid #999';
            cell.style.display = 'flex';
            cell.style.justifyContent = 'center';
            cell.style.alignItems = 'center';
            cell.style.cursor = 'pointer';
            cell.style.fontSize = '1.2rem';
            cell.style.fontWeight = 'bold';
            cell.dataset.idx = i;

            cell.onclick = () => clickMine(cell, i);
            cell.oncontextmenu = (e) => {
                e.preventDefault();
                if (gameOver || cell.style.background === 'white') return;
                if (cell.innerText === '🚩') {
                    cell.innerText = '';
                } else {
                    cell.innerText = '🚩';
                }
            };

            gridEl.appendChild(cell);
        });

        document.getElementById('mine-count').innerText = bombCount;
    };

    const clickMine = (cell, idx) => {
        if (gameOver || cell.innerText === '🚩' || cell.style.background === 'white') return;

        const val = grid[idx];
        if (val === 'B') {
            cell.style.background = 'red';
            cell.innerText = '💣';
            gameOver = true;
            revealAll();
            document.getElementById('mine-msg').innerHTML = '<span style="color:red">PATLADIN!</span>';
        } else {
            cell.style.background = 'white';
            if (val > 0) {
                cell.innerText = val;
                cell.style.color = ['blue', 'green', 'red', 'purple', 'maroon', 'turquoise', 'black', 'gray'][val - 1];
            } else {
                // Flood fill for empty
                expand(idx);
            }
            checkWin();
        }
    };

    function expand(idx) {
        const r = Math.floor(idx / size);
        const c = idx % size;

        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                    const nIdx = nr * size + nc;
                    const nCell = document.getElementById('mine-grid').children[nIdx];
                    if (nCell.style.background !== 'white' && nCell.innerText !== '🚩') {
                        nCell.style.background = 'white';
                        if (grid[nIdx] > 0) {
                            nCell.innerText = grid[nIdx];
                            nCell.style.color = ['blue', 'green', 'red', 'purple', 'maroon', 'turquoise', 'black', 'gray'][grid[nIdx] - 1];
                        } else {
                            expand(nIdx);
                        }
                    }
                }
            }
        }
    }

    function revealAll() {
        const cells = document.getElementById('mine-grid').children;
        grid.forEach((val, i) => {
            if (val === 'B') {
                cells[i].innerText = '💣';
                if (cells[i].style.background !== 'red') cells[i].style.background = '#e74c3c';
            }
        });
    }

    function checkWin() {
        if (gameOver) return;
        const cells = document.getElementById('mine-grid').children;
        let revealed = 0;
        for (let i = 0; i < cells.length; i++) {
            if (cells[i].style.background === 'white') revealed++;
        }
        if (revealed === size * size - bombCount) {
            gameOver = true;
            document.getElementById('mine-msg').innerHTML = '<span style="color:green">KAZANDIN!</span>';
        }
    }

    document.getElementById('mine-restart').onclick = startGameMine;
    startGameMine();
}





// --- MISSING GAMES ---

function initXOX(container) {
    let board = Array(9).fill(null);
    let isX = true;
    let gameOver = false;

    container.innerHTML = `
        <style>
            .xox-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; width: 200px; aspect-ratio: 1; }
            .xox-cell { background: rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; font-size: 2.5rem; font-weight: bold; cursor: pointer; border-radius: 8px; }
            .xox-cell:hover { background: rgba(255,255,255,0.2); }
        </style>
        <div class="center-flex">
            <h3>XOX</h3>
            <div id="xox-status" style="margin-bottom: 10px;">Sıra: X</div>
            <div class="xox-grid">
                ${Array(9).fill(0).map((_, i) => `<div class="xox-cell" data-idx="${i}"></div>`).join('')}
            </div>
            <button id="xox-restart" class="btn" style="margin-top: 20px;">Yeniden Başla</button>
        </div>
    `;

    const handleClick = (e) => {
        if (gameOver) return;
        const idx = e.target.dataset.idx;
        if (!idx || board[idx]) return;

        board[idx] = isX ? 'X' : 'O';
        e.target.innerText = board[idx];
        e.target.style.color = isX ? '#6c5ce7' : '#e17055';

        if (checkWin()) {
            document.getElementById('xox-status').innerHTML = `<span style="color:${isX ? '#6c5ce7' : '#e17055'}">${isX ? 'X' : 'O'} KAZANDI! 🎉</span>`;
            gameOver = true;
        } else if (board.every(c => c)) {
            document.getElementById('xox-status').innerText = "BERABERE!";
            gameOver = true;
        } else {
            isX = !isX;
            document.getElementById('xox-status').innerHTML = `Sıra: <span style="color:${isX ? '#6c5ce7' : '#e17055'}">${isX ? 'X' : 'O'}</span>`;
        }
    };

    const checkWin = () => {
        const wins = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8],
            [0, 3, 6], [1, 4, 7], [2, 5, 8],
            [0, 4, 8], [2, 4, 6]
        ];
        return wins.some(w => w.every(i => board[i] === (isX ? 'X' : 'O')));
    };

    const restart = () => {
        board = Array(9).fill(null);
        isX = true;
        gameOver = false;
        container.querySelectorAll('.xox-cell').forEach(c => c.innerText = '');
        document.getElementById('xox-status').innerText = "Sıra: X";
    };

    container.querySelectorAll('.xox-cell').forEach(c => c.onclick = handleClick);
    document.getElementById('xox-restart').onclick = restart;
}




function initDetective(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div style="display:flex; justify-content:space-between; width:100%; max-width:400px; align-items:center;">
                <h3>Şifre Çözücü 🕵️‍♂️</h3>
                <button class="btn" style="padding:5px 10px; font-size:0.8rem; background:#95a5a6;" onclick="toggleHelp()">?</button>
            </div>
            
            <div id="det-help" style="display:none; background:rgba(0,0,0,0.8); padding:10px; border-radius:8px; font-size:0.9rem; margin-bottom:10px; max-width:400px; text-align:left;">
                <p>1. Bilgisayar 0-9 arası 4 rakam tutar (Rakamlar aynı olabilir).</p>
                <p>2. Tahminini gir.</p>
                <p>3. <span style="color:#2ecc71;">+X</span>: Hem rakam hem yeri doğru.</p>
                <p>4. <span style="color:#e17055;">-Y</span>: Rakam doğru ama yeri yanlış.</p>
            </div>

            <div id="detective-history" style="height: 200px; overflow-y: auto; width: 100%; max-width:400px; border: 1px solid #333; margin: 10px 0; padding: 10px; text-align: left; background:rgba(255,255,255,0.05);"></div>
            
            <div style="display: flex; gap: 5px; margin-bottom:10px;">
                <input type="number" id="det-in-1" min="0" max="9" class="det-input" style="width: 50px; height:50px; text-align: center; font-size:1.5rem; border-radius:8px; border:none;">
                <input type="number" id="det-in-2" min="0" max="9" class="det-input" style="width: 50px; height:50px; text-align: center; font-size:1.5rem; border-radius:8px; border:none;">
                <input type="number" id="det-in-3" min="0" max="9" class="det-input" style="width: 50px; height:50px; text-align: center; font-size:1.5rem; border-radius:8px; border:none;">
                <input type="number" id="det-in-4" min="0" max="9" class="det-input" style="width: 50px; height:50px; text-align: center; font-size:1.5rem; border-radius:8px; border:none;">
            </div>
            
            <div style="display:flex; gap:10px;">
                <button id="det-check" class="btn" style="background:#2ecc71;">Kontrol Et</button>
                <button id="det-restart" class="btn" style="background:#e74c3c;">Yeniden</button>
            </div>
        </div>
    `;

    window.toggleHelp = () => {
        const el = document.getElementById('det-help');
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    };

    // Auto-jump inputs
    const inputs = container.querySelectorAll('.det-input');
    inputs.forEach((inp, idx) => {
        inp.oninput = (e) => {
            if (e.target.value.length > 0) {
                e.target.value = e.target.value.slice(-1); // Keep last digit
                if (idx < 3) inputs[idx + 1].focus();
            }
        };
        inp.onkeydown = (e) => {
            if (e.key === 'Backspace' && inp.value === '' && idx > 0) {
                inputs[idx - 1].focus();
            }
            if (e.key === 'Enter') {
                checkCode();
            }
        };
    });

    let code = [];
    let gameOver = false;

    const startDet = () => {
        code = [
            Math.floor(Math.random() * 10),
            Math.floor(Math.random() * 10),
            Math.floor(Math.random() * 10),
            Math.floor(Math.random() * 10)
        ];
        gameOver = false;
        document.getElementById('detective-history').innerHTML = '<div style="color:#aaa; text-align:center;">Oyun Başladı! Tahmin yap.</div>';
        inputs.forEach(i => i.value = '');
        inputs[0].focus();
    };

    const checkCode = () => {
        if (gameOver) return;
        const vals = Array.from(inputs).map(i => i.value);
        if (vals.some(v => v === '')) return;

        const guess = vals.map(v => parseInt(v));
        let exact = 0; // Doğru yer
        let partial = 0; // Yanlış yer

        let codeCopy = [...code];
        let guessCopy = [...guess];

        // Exact
        for (let i = 0; i < 4; i++) {
            if (guessCopy[i] === codeCopy[i]) {
                exact++;
                codeCopy[i] = -1;
                guessCopy[i] = -2;
            }
        }
        // Partial
        for (let i = 0; i < 4; i++) {
            if (guessCopy[i] !== -2) {
                const idx = codeCopy.indexOf(guessCopy[i]);
                if (idx !== -1) {
                    partial++;
                    codeCopy[idx] = -1;
                }
            }
        }

        const hist = document.getElementById('detective-history');
        const entry = document.createElement('div');
        entry.style.borderBottom = '1px solid rgba(255,255,255,0.1)';
        entry.style.padding = '5px';
        entry.innerHTML = `
            <span style="font-family:monospace; font-size:1.2rem; letter-spacing:5px;">${guess.join('')}</span> 
            <span style="float:right;">
                <span style="color:#2ecc71; font-weight:bold;">+${exact}</span> 
                <span style="color:#e17055; font-weight:bold; margin-left:10px;">-${partial}</span>
            </span>
        `;
        hist.prepend(entry);

        inputs.forEach(i => i.value = '');
        inputs[0].focus();

        if (exact === 4) {
            const win = document.createElement('div');
            win.innerHTML = '<b style="color:#00cec9; display:block; text-align:center; margin-bottom:10px;">ŞİFRE KIRILDI! TEBRİKLER! 🎉</b>';
            hist.prepend(win);
            gameOver = true;
        }
    };

    document.getElementById('det-check').onclick = checkCode;
    document.getElementById('det-restart').onclick = startDet;

    startDet();
}




function initSudoku(container) {
    let size = 9;
    let currentBoard = [];
    let currentSolution = [];
    let difficulty = 2; // Hints count factor

    const boxSizes = {
        4: [2, 2],
        6: [2, 3],
        9: [3, 3]
    };

    container.innerHTML = `
        <style>
            .sudoku-grid { display: grid; gap: 1px; background: #555; border: 2px solid #333; margin: 0 auto; user-select: none; }
            .sudoku-cell { background: white; color: black; display: flex; align-items: center; justify-content: center; padding: 0; font-weight: bold; position: relative; }
            .sudoku-cell input { width: 100%; height: 100%; border: none; text-align: center; font-weight: bold; background: transparent; color: #333; outline: none; padding: 0; margin: 0; font-size: inherit; }
            .sudoku-cell.fixed { background: #e0e0e0; color: #000; }
            .sudoku-cell.selected { background: #b2bec3; }
            .sudoku-cell.wrong { color: red; }
            .sudoku-controls { display: flex; gap: 10px; margin-top: 10px; justify-content: center; flex-wrap: wrap; }
            .size-btn { padding: 5px 10px; font-size: 0.9rem; background: #555; border: none; color: white; cursor: pointer; border-radius: 4px; }
            .size-btn.active { background: #6c5ce7; }
        </style>
        <div class="center-flex" style="justify-content: flex-start; padding-top: 10px;">
            <div style="display:flex; justify-content:space-between; width:100%; max-width:350px; align-items:center;">
                <h3>Sudoku</h3>
                <div id="size-selector">
                    <button class="size-btn" onclick="setSudokuSize(4)">4x4</button>
                    <button class="size-btn" onclick="setSudokuSize(6)">6x6</button>
                    <button class="size-btn active" onclick="setSudokuSize(9)">9x9</button>
                </div>
            </div>
            
            <div id="sudoku-board" class="sudoku-grid"></div>
            
            <div class="sudoku-controls">
                <button id="sudoku-check" class="btn" style="background: #2ecc71;">Kontrol</button>
                <button id="sudoku-pass" class="btn" style="background: #e67e22;">Pas (Çöz)</button>
                <button id="sudoku-new" class="btn" style="background: #3498db;">Yeni</button>
            </div>
            <div id="sudoku-msg" style="margin-top: 10px; font-weight: bold; height: 20px;"></div>
        </div>
    `;

    window.setSudokuSize = (s) => {
        size = s;
        document.querySelectorAll('.size-btn').forEach(b => {
            b.classList.toggle('active', parseInt(b.innerText) === s || (s === 9 && b.innerText === '9x9'));
        });
        startNewGame();
    };

    const getBaseBoard = (s) => {
        if (s === 4) return [
            1, 2, 3, 4,
            3, 4, 1, 2,
            2, 1, 4, 3,
            4, 3, 2, 1
        ];
        if (s === 6) return [
            1, 2, 3, 4, 5, 6,
            4, 5, 6, 1, 2, 3,
            2, 3, 1, 5, 6, 4,
            5, 6, 4, 2, 3, 1,
            3, 1, 2, 6, 4, 5,
            6, 4, 5, 3, 1, 2
        ];
        return [
            5, 3, 4, 6, 7, 8, 9, 1, 2,
            6, 7, 2, 1, 9, 5, 3, 4, 8,
            1, 9, 8, 3, 4, 2, 5, 6, 7,
            8, 5, 9, 7, 6, 1, 4, 2, 3,
            4, 2, 6, 8, 5, 3, 7, 9, 1,
            7, 1, 3, 9, 2, 4, 8, 5, 6,
            9, 6, 1, 5, 3, 7, 2, 8, 4,
            2, 8, 7, 4, 1, 9, 6, 3, 5,
            3, 4, 5, 2, 8, 6, 1, 7, 9
        ];
    };

    const shuffleBoard = (base, s) => {
        let board = [...base];
        const rows = s;
        const [boxH, boxW] = boxSizes[s];

        // Shuffle within bands (rows)
        // A band is boxH rows. There are s/boxH bands.
        // Actually for 9x9 (3x3 boxes), bands are rows 0-2, 3-5, 6-8.
        // For 6x6 (2x3 boxes), bands are rows 0-1, 2-3, 4-5.
        // For 4x4 (2x2 boxes), bands are rows 0-1, 2-3.

        // Swap rows within bands
        for (let b = 0; b < s; b += boxH) {
            for (let i = 0; i < 5; i++) {
                const r1 = b + Math.floor(Math.random() * boxH);
                const r2 = b + Math.floor(Math.random() * boxH);
                if (r1 === r2) continue;
                // Swap row r1 and r2
                const row1 = board.slice(r1 * s, (r1 + 1) * s);
                const row2 = board.slice(r2 * s, (r2 + 1) * s);
                board.splice(r1 * s, s, ...row2);
                board.splice(r2 * s, s, ...row1);
            }
        }

        // Col shuffling is harder on 1D array, easiest is transpose -> row shuffle -> transpose
        // But for simplicity, we can validly swap numbers.
        // Swap numbers
        const nums = Array.from({ length: s }, (_, i) => i + 1);
        for (let i = nums.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [nums[i], nums[j]] = [nums[j], nums[i]];
        }
        // Map board
        // map[original_num] = new_num
        const map = {};
        for (let i = 1; i <= s; i++) map[i] = nums[i - 1];
        board = board.map(n => map[n]);

        return board;
    };

    const startNewGame = () => {
        const base = getBaseBoard(size);
        currentSolution = shuffleBoard(base, size);

        // Create puzzle by removing hints
        // Keep roughly 40-50% filled
        const total = size * size;
        const filledCount = Math.floor(total * 0.45);
        currentBoard = Array(total).fill(0);

        const indices = Array.from({ length: total }, (_, i) => i);
        // Shuffle indices
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }

        for (let i = 0; i < filledCount; i++) {
            currentBoard[indices[i]] = currentSolution[indices[i]];
        }

        render();
    };

    const render = () => {
        const grid = document.getElementById('sudoku-board');
        grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
        grid.innerHTML = '';
        grid.style.maxWidth = size === 4 ? '200px' : size === 6 ? '280px' : '350px';
        grid.style.aspectRatio = '1';

        const [boxH, boxW] = boxSizes[size];

        currentBoard.forEach((val, i) => {
            const cell = document.createElement('div');
            cell.className = 'sudoku-cell';

            const row = Math.floor(i / size);
            const col = i % size;

            // Borders
            if ((col + 1) % boxW === 0 && col < size - 1) cell.style.borderRight = '2px solid #333';
            if ((col) % boxW === 0 && col > 0) cell.style.borderLeft = '1px solid #333'; // Refine
            if ((row + 1) % boxH === 0 && row < size - 1) cell.style.borderBottom = '2px solid #333';

            cell.style.fontSize = size > 6 ? '1rem' : '1.2rem';

            if (val !== 0) {
                cell.innerText = val;
                cell.classList.add('fixed');
            } else {
                const input = document.createElement('input');
                input.type = 'tel'; // Keypad on mobile
                input.maxLength = 1;
                input.oninput = (e) => {
                    const v = parseInt(e.target.value);
                    if (isNaN(v) || v === 0) e.target.value = '';
                    else e.target.value = v; // Clean input
                    e.target.parentElement.classList.remove('wrong');
                };
                cell.appendChild(input);
            }
            grid.appendChild(cell);
        });
        document.getElementById('sudoku-msg').innerText = '';
    };

    const check = () => {
        let correct = true;
        const inputs = document.querySelectorAll('.sudoku-cell input');
        inputs.forEach(inp => {
            const cell = inp.parentElement;
            const idx = Array.from(document.getElementById('sudoku-board').children).indexOf(cell);
            const val = parseInt(inp.value);

            if (val !== currentSolution[idx]) {
                correct = false;
                if (inp.value) cell.classList.add('wrong');
            } else {
                cell.classList.remove('wrong');
                inp.style.color = '#2ecc71';
            }
        });

        const filled = Array.from(inputs).every(i => i.value !== '');
        const msg = document.getElementById('sudoku-msg');

        if (correct && filled) {
            msg.innerHTML = '<span style="color:#2ecc71">TEBRİKLER! 🎉</span>';
        } else {
            msg.innerHTML = '<span style="color:#e74c3c">Hatalar var.</span>';
        }
    };

    const pass = () => {
        if (!confirm('Bulmacayı çözmek istediğine emin misin?')) return;
        currentBoard = [...currentSolution];
        render();
        document.getElementById('sudoku-msg').innerHTML = '<span style="color:#f1c40f">Bulmaca çözüldü.</span>';
    };

    document.getElementById('sudoku-check').onclick = check;
    document.getElementById('sudoku-pass').onclick = pass;
    document.getElementById('sudoku-new').onclick = startNewGame;

    startNewGame();
}




function initNonogram(container) {
    const size = 6; // 6x6 is better for mobile
    let solution = [];
    let board = [];

    const generate = () => {
        solution = [];
        for (let r = 0; r < size; r++) {
            let row = [];
            for (let c = 0; c < size; c++) row.push(Math.random() > 0.4 ? 1 : 0);
            solution.push(row);
        }
        // Ensure not empty
        if (solution.every(r => r.every(c => c === 0))) {
            solution[Math.floor(Math.random() * size)][Math.floor(Math.random() * size)] = 1;
        }
        board = Array(size * size).fill(0);
    };

    const getHints = (arr) => {
        let hints = [];
        let count = 0;
        for (let val of arr) {
            if (val === 1) count++;
            else if (count > 0) {
                hints.push(count);
                count = 0;
            }
        }
        if (count > 0) hints.push(count);
        return hints.length ? hints : [0];
    };

    const render = () => {
        const rowHints = solution.map(row => getHints(row));
        const colHints = [];
        for (let c = 0; c < size; c++) {
            let col = [];
            for (let r = 0; r < size; r++) col.push(solution[r][c]);
            colHints.push(getHints(col));
        }

        container.innerHTML = `
            <style>
                .nono-container { display: grid; grid-template-columns: 60px 1fr; gap: 4px; max-width: 350px; user-select:none; }
                .nono-hints-top { display: grid; grid-template-columns: repeat(${size}, 1fr); gap: 2px; align-items: end; justify-items: center; padding-bottom: 5px; font-size: 0.9rem; font-weight: bold; color:#ecf0f1; }
                .nono-hints-left { display: grid; grid-template-rows: repeat(${size}, 1fr); gap: 2px; align-items: center; justify-items: end; padding-right: 8px; font-size: 0.9rem; font-weight: bold; color:#ecf0f1; }
                .nono-grid { display: grid; grid-template-columns: repeat(${size}, 1fr); gap: 2px; background: #333; border: 2px solid #fff; aspect-ratio: 1; }
                .nono-cell { background: #b2bec3; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; transition: background 0.1s; position:relative; }
                .nono-cell.filled { background: #2d3436; }
                .nono-cell.crossed { background: #b2bec3; }
                .nono-cell.crossed::after { content: '×'; color: #c0392b; font-size: 2rem; font-weight: bold; }
                .nono-controls { display:flex; gap:10px; margin-top:15px; }
            </style>
            <div class="center-flex">
                <h3>Kare Karalamaca</h3>
                <div class="nono-container">
                    <div></div> <!-- Corner -->
                    <div class="nono-hints-top">
                        ${colHints.map(h => `<div>${h.join('<br>')}</div>`).join('')}
                    </div>
                    <div class="nono-hints-left">
                        ${rowHints.map(h => `<div>${h.join(' ')}</div>`).join('')}
                    </div>
                    <div id="nono-grid" class="nono-grid">
                        ${Array(size * size).fill(0).map((_, i) => `<div class="nono-cell" data-idx="${i}"></div>`).join('')}
                    </div>
                </div>
                <div id="nono-msg" style="margin-top:20px; font-weight:bold; height:20px;"></div>
                <div class="nono-controls">
                    <button id="nono-check" class="btn" style="background:#2ecc71;">Kontrol</button>
                    <button id="nono-new" class="btn" style="background:#3498db;">Yeni</button>
                </div>
            </div>
        `;

        document.getElementById('nono-grid').onclick = handleClick;
        document.getElementById('nono-check').onclick = checkWin;
        document.getElementById('nono-new').onclick = () => { generate(); render(); };
    };

    const handleClick = (e) => {
        const idx = parseInt(e.target.dataset.idx);
        if (isNaN(idx)) return;

        // Cycle: Empty (0) -> Filled (1) -> Crossed (2) -> Empty (0)
        board[idx] = (board[idx] + 1) % 3;

        const cell = e.target;
        cell.className = 'nono-cell'; // Reset
        if (board[idx] === 1) cell.classList.add('filled');
        if (board[idx] === 2) cell.classList.add('crossed');
    };

    const checkWin = () => {
        let correct = true;
        for (let i = 0; i < size * size; i++) {
            const r = Math.floor(i / size);
            const c = i % size;
            const isFilled = board[i] === 1; // User filled
            const shouldBeFilled = solution[r][c] === 1; // Solution filled

            // Note: Crossed (2) or Empty (0) both count as 'not filled'. 
            // Strict checking: User must NOT fill empty spots.
            if (isFilled !== shouldBeFilled) {
                correct = false;
                break;
            }
        }

        const msg = document.getElementById('nono-msg');
        if (correct) {
            msg.innerHTML = '<span style="color:#2ecc71">Doğru! 🎉</span>';
            // Auto-fill visuals?
        } else {
            msg.innerHTML = '<span style="color:#e74c3c">Yanlış! Kontrol et.</span>';
        }
    };

    generate();
    render();
}




function initPyramid(container) {
    let levels = [];
    let targetSum = 0;
    let selected = [];

    const generate = () => {
        levels = [];
        // 5 Levels
        for (let r = 0; r < 5; r++) {
            let row = [];
            for (let c = 0; c <= r; c++) {
                row.push(Math.floor(Math.random() * 9) + 1);
            }
            levels.push(row);
        }

        // Pick a valid path to set target
        let sum = levels[0][0];
        let c = 0;
        for (let r = 0; r < 4; r++) {
            // Move left (c) or right (c+1)
            const moveRight = Math.random() > 0.5;
            if (moveRight) c++;
            sum += levels[r + 1][c];
        }
        targetSum = sum;
    };

    const render = () => {
        container.innerHTML = `
            <style>
                .pyr-row { display: flex; justify-content: center; gap: 10px; margin-bottom: 10px; }
                .pyr-node { width: 45px; height: 45px; border-radius: 50%; background: #34495e; display: flex; align-items: center; justify-content: center; font-weight: bold; cursor: pointer; border: 3px solid transparent; transition: all 0.2s; font-size: 1.2rem; user-select: none; }
                .pyr-node.selected { background: #e67e22; border-color: #fff; transform: scale(1.1); box-shadow: 0 0 10px #e67e22; }
                .pyr-node.correct { background: #2ecc71; border-color: #fff; }
            </style>
            <div class="center-flex">
                <h3>Sihirli Piramit</h3>
                <p style="margin-bottom:15px; color:#bdc3c7;">Tepeden başla, aşağı in.<br>Hedef Toplam: <b style="color:#f1c40f; font-size:1.5rem;">${targetSum}</b></p>
                <div id="pyr-board">
                    ${levels.map((row, r) => `
                        <div class="pyr-row">
                            ${row.map((val, c) => `<div class="pyr-node" data-r="${r}" data-c="${c}" data-val="${val}">${val}</div>`).join('')}
                        </div>
                    `).join('')}
                </div>
                <div id="pyr-status" style="margin: 15px 0; font-size:1.2rem; min-height:30px; font-weight:bold;">Şu an: 0</div>
                <div style="display:flex; gap:10px;">
                    <button id="pyr-check" class="btn" style="background:#2ecc71;">Kontrol</button>
                    <button id="pyr-new" class="btn" style="background:#3498db;">Yeni</button>
                </div>
            </div>
        `;

        document.getElementById('pyr-board').onclick = handleClick;
        document.getElementById('pyr-check').onclick = check;
        document.getElementById('pyr-new').onclick = () => { selected = []; generate(); render(); };
        updateStatus();
    };

    const updateStatus = () => {
        const sum = selected.reduce((a, b) => a + b.val, 0);
        const status = document.getElementById('pyr-status');
        if (status) status.innerText = `Şu an: ${sum}`;
    };

    const handleClick = (e) => {
        const node = e.target;
        if (!node.classList.contains('pyr-node')) return;

        const r = parseInt(node.dataset.r);
        const c = parseInt(node.dataset.c);
        const val = parseInt(node.dataset.val);

        if (node.classList.contains('selected')) {
            node.classList.remove('selected');
            selected = selected.filter(s => !(s.r === r && s.c === c));
        } else {
            // Ensure only one per row
            const existingInRow = selected.find(s => s.r === r);
            if (existingInRow) {
                const el = document.querySelector(`.pyr-node[data-r="${r}"][data-c="${existingInRow.c}"]`);
                if (el) el.classList.remove('selected');
                selected = selected.filter(s => s.r !== r);
            }
            node.classList.add('selected');
            selected.push({ r, c, val });
            selected.sort((a, b) => a.r - b.r);
        }
        updateStatus();
    };

    const check = () => {
        const sum = selected.reduce((a, b) => a + b.val, 0);
        const status = document.getElementById('pyr-status');

        if (selected.length !== 5) {
            status.innerHTML = '<span style="color:#e74c3c">Her satırdan 1 sayı seçmelisin!</span>';
            return;
        }

        // Check path connectivity
        let connected = true;
        for (let i = 0; i < selected.length - 1; i++) {
            const curr = selected[i];
            const next = selected[i + 1];
            if (next.r !== curr.r + 1 || (next.c !== curr.c && next.c !== curr.c + 1)) {
                connected = false;
                break;
            }
        }

        if (!connected) {
            status.innerHTML = '<span style="color:#e74c3c">Yol birbirine bağlı değil! ❌</span>';
        } else if (sum === targetSum) {
            status.innerHTML = '<span style="color:#2ecc71">MÜKEMMEL! 🎉</span>';
            document.querySelectorAll('.pyr-node.selected').forEach(n => n.classList.add('correct'));
        } else {
            status.innerHTML = `<span style="color:#e74c3c">Yanlış Toplam! (${sum}) ❌</span>`;
        }
    };

    generate();
    render();
}



function initKelimece(container) {
    const wordsData = [
        { w: "KALEM", cat: "Kırtasiye" }, { w: "KİTAP", cat: "Eğitim" }, { w: "MASA", cat: "Eşya" },
        { w: "DOLAP", cat: "Eşya" }, { w: "SEVGİ", cat: "Duygu" }, { w: "GÜNEŞ", cat: "Doğa" },
        { w: "BULUT", cat: "Doğa" }, { w: "DENİZ", cat: "Doğa" }, { w: "BALIK", cat: "Hayvan" },
        { w: "ÇİÇEK", cat: "Bitki" }, { w: "BAHÇE", cat: "Yer" }, { w: "OKUL", cat: "Eğitim" },
        { w: "SINIF", cat: "Eğitim" }, { w: "KAPI", cat: "Eşya" }, { w: "TABLO", cat: "Sanat" }
    ];
    let target = "";
    let guesses = [];
    let currentGuess = "";
    let gameOver = false;

    // Build the grid
    container.innerHTML = `
        <style>
            .kelime-grid { display: grid; gap: 5px; padding: 10px; margin-bottom: 5px; }
            .kelime-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
            .kelime-cell { width: 40px; height: 40px; border: 2px solid #555; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: bold; background: #222; text-transform: uppercase; }
            .kelime-cell.correct { background: #2ecc71; border-color: #2ecc71; }
            .kelime-cell.present { background: #f1c40f; border-color: #f1c40f; color: #000;}
            .kelime-cell.absent { background: #7f8c8d; border-color: #7f8c8d; }
            .kelime-key { padding: 10px 5px; background: #636e72; border-radius: 4px; border: none; font-weight: bold; cursor: pointer; color: white; flex: 1; }
        </style>
        <div class="center-flex">
            <div id="kelime-cat" style="color: #fab1a0; font-size: 0.9rem; margin-bottom: 5px; font-style: italic;">İpucu: ...</div>
            <div id="kelime-grid" class="kelime-grid">
                ${Array(6).fill(0).map(() => `
                    <div class="kelime-row">
                        ${Array(5).fill(0).map(() => `<div class="kelime-cell"></div>`).join('')}
                    </div>
                `).join('')}
            </div>
            <div id="kelime-keyboard" style="display: flex; flex-direction: column; gap: 5px; width: 100%; max-width: 350px;"></div>
            <div id="kelime-msg" style="margin-top: 10px; font-weight: bold; height: 20px;"></div>
            <button id="kelime-restart" class="btn" style="margin-top: 10px;">Yeniden</button>
        </div>
    `;

    const restart = () => {
        const selected = wordsData[Math.floor(Math.random() * wordsData.length)];
        target = selected.w;
        document.getElementById('kelime-cat').innerText = `İpucu: ${selected.cat}`;
        guesses = [];
        currentGuess = "";
        gameOver = false;
        document.getElementById('kelime-msg').innerText = "";
        renderGrid();
        renderKeyboard();
    };

    const renderGrid = () => {
        const rows = document.querySelectorAll('.kelime-row');
        rows.forEach((row, i) => {
            const cells = row.children;
            const guess = guesses[i] || (i === guesses.length ? currentGuess : "");

            for (let j = 0; j < 5; j++) {
                cells[j].innerText = guess[j] || "";
                cells[j].className = "kelime-cell"; // Reset

                if (i < guesses.length) {
                    const letter = guess[j];
                    if (target[j] === letter) {
                        cells[j].classList.add('correct');
                    } else if (target.includes(letter)) {
                        cells[j].classList.add('present');
                    } else {
                        cells[j].classList.add('absent');
                    }
                }
            }
        });
    };

    const handleKey = (key) => {
        if (gameOver) return;

        if (key === 'ENTER') {
            if (currentGuess.length !== 5) {
                document.getElementById('kelime-msg').innerText = "5 harf olmalı!";
                setTimeout(() => document.getElementById('kelime-msg').innerText = "", 1000);
                return;
            }
            guesses.push(currentGuess);
            if (currentGuess === target) {
                gameOver = true;
                document.getElementById('kelime-msg').innerHTML = "<span style='color:#2ecc71'>TEBRİKLER! 🎉</span>";
            } else if (guesses.length === 6) {
                gameOver = true;
                document.getElementById('kelime-msg').innerHTML = `Bitti! Kelime: <span style='color:#fab1a0'>${target}</span>`;
            }
            currentGuess = "";
            renderGrid();
        } else if (key === 'DEL') {
            currentGuess = currentGuess.slice(0, -1);
            renderGrid();
        } else {
            if (currentGuess.length < 5) {
                currentGuess += key;
                renderGrid();
            }
        }
    };

    const renderKeyboard = () => {
        const kb = document.getElementById('kelime-keyboard');
        kb.innerHTML = '';
        const rows = [
            "E R T Y U I O P Ğ Ü",
            "A S D F G H J K L Ş İ",
            "ENTER Z C V B N M Ö Ç DEL"
        ];

        rows.forEach(rowStr => {
            const rowEl = document.createElement('div');
            rowEl.style.display = 'flex';
            rowEl.style.gap = '3px';

            rowStr.split(' ').forEach(key => {
                const btn = document.createElement('button');
                btn.className = 'kelime-key';
                btn.innerText = key === 'ENTER' ? 'OK' : key === 'DEL' ? '←' : key;
                btn.onclick = () => handleKey(key);
                rowEl.appendChild(btn);
            });
            kb.appendChild(rowEl);
        });
    };

    document.getElementById('kelime-restart').onclick = restart;
    restart();
}


function initVampire(container) {
    let players = [];
    let gamePhase = 'setup'; // setup, reveal, night_start, night_vampire, night_doctor, day_results, day_vote
    let currentRevealIdx = 0;
    let nightActions = { vampire: null, doctor: null };
    let message = "";

    const ROLES = {
        vampire: { name: 'Vampir', icon: '🧛', desc: 'Gece gizlice bir köylüyü seç.' },
        villager: { name: 'Köylü', icon: '🧑‍🌾', desc: 'Vampirleri bulmaya çalış.' },
        doctor: { name: 'Doktor', icon: '💉', desc: 'Bir kişiyi koruma altına al.' }
    };

    const render = () => {
        container.innerHTML = '';
        const wrapper = document.createElement('div');
        wrapper.className = 'center-flex';
        wrapper.style.width = '100%';
        wrapper.style.height = '100%';
        container.appendChild(wrapper);

        if (gamePhase === 'setup') {
            wrapper.innerHTML = `
                <div class="vampire-setup">
                    <div style="font-size: 3rem;">🧛‍♂️</div>
                    <h3>Vampir Köylü</h3>
                    <p>Oyuncu Sayısı</p>
                    <div style="display:flex; align-items:center; gap:15px; margin:20px 0;">
                        <button class="btn" style="padding:10px 20px;" onclick="vChange(-1)">-</button>
                        <span id="v-count" style="font-size: 2.5rem; font-weight:bold; width: 60px; text-align:center;">5</span>
                        <button class="btn" style="padding:10px 20px;" onclick="vChange(1)">+</button>
                    </div>
                    <button class="btn" style="width:100%; background:#e74c3c;" onclick="vStart()">OYUNU BAŞLAT</button>
                </div>
            `;
            window.vChange = (d) => {
                const el = document.getElementById('v-count');
                let v = parseInt(el.innerText) + d;
                if (v >= 4 && v <= 12) el.innerText = v;
            };
            window.vStart = () => {
                const count = parseInt(document.getElementById('v-count').innerText);
                setupPlayers(count);
                gamePhase = 'reveal';
                render();
            };

        } else if (gamePhase === 'reveal') {
            if (currentRevealIdx >= players.length) {
                gamePhase = 'night_start';
                render();
                return;
            }
            wrapper.innerHTML = `
                <h3>Oyuncu ${currentRevealIdx + 1}</h3>
                <p>Rolünü kimseye gösterme!</p>
                <div id="v-card" class="role-card role-hidden" style="width:250px;" onclick="vReveal()">
                    <h3>GİZLİ</h3>
                </div>
                <button id="v-next" class="btn" style="display:none; margin-top:20px;" onclick="vNextReveal()">Sıradaki</button>
            `;
            window.vReveal = () => {
                const card = document.getElementById('v-card');
                const p = players[currentRevealIdx];
                card.classList.remove('role-hidden');
                card.style.background = p.role === 'vampire' ? 'linear-gradient(135deg, #2c3e50, #c0392b)' : 'linear-gradient(135deg, #2c3e50, #2980b9)';
                card.innerHTML = `
                    <div style="font-size:3rem;">${ROLES[p.role].icon}</div>
                    <h2>${ROLES[p.role].name}</h2>
                    <p style="margin-top:10px;">${ROLES[p.role].desc}</p>
                `;
                document.getElementById('v-next').style.display = 'block';
            };
            window.vNextReveal = () => {
                currentRevealIdx++;
                render();
            };

        } else if (gamePhase === 'night_start') {
            wrapper.innerHTML = `
                <div style="text-align:center; padding:20px; background:#0c0c14; border-radius:15px; width:100%;">
                    <h2 style="color:#a29bfe; margin-bottom:20px;">Gece Oluyor... 🌙</h2>
                    <p>Herkes gözlerini kapatsın.</p>
                    <button class="btn" style="background:#5f27cd; margin-top:30px;" onclick="vNightStart()">GECEYİ BAŞLAT</button>
                </div>
            `;
            window.vNightStart = () => {
                nightActions = { vampire: null, doctor: null };
                gamePhase = 'night_vampire';
                render();
            };

        } else if (gamePhase === 'night_vampire') {
            wrapper.innerHTML = `
                <div style="width:100%; padding:10px;">
                    <h3 style="color:#e74c3c; text-align:center; margin-bottom:20px;">Vampir Sırası 🧛</h3>
                    <p style="text-align:center; font-size:0.9rem; margin-bottom:20px;">Bir kurban seç (Kimseye belli etme!)</p>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        ${players.map((p, i) => `
                            <button class="btn" style="padding:15px; background:${p.dead ? '#333' : '#222'}; opacity:${p.dead ? 0.5 : 1};" 
                                ${p.dead ? 'disabled' : `onclick="vVampireChoice(${i})"`}>
                                ${i + 1}. Oyuncu ${p.role === 'vampire' ? '(Sen)' : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
            window.vVampireChoice = (idx) => {
                nightActions.vampire = idx;
                gamePhase = 'night_doctor';
                render();
            };

        } else if (gamePhase === 'night_doctor') {
            const hasDoctor = players.some(p => p.role === 'doctor' && !p.dead);
            if (!hasDoctor) {
                gamePhase = 'day_results';
                render();
                return;
            }
            wrapper.innerHTML = `
                <div style="width:100%; padding:10px;">
                    <h3 style="color:#3498db; text-align:center; margin-bottom:20px;">Doktor Sırası 💉</h3>
                    <p style="text-align:center; font-size:0.9rem; margin-bottom:20px;">Kimi korumak istersin?</p>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        ${players.map((p, i) => `
                            <button class="btn" style="padding:15px; background:${p.dead ? '#333' : '#222'}; opacity:${p.dead ? 0.5 : 1};" 
                                ${p.dead ? 'disabled' : `onclick="vDoctorChoice(${i})"`}>
                                ${i + 1}. Oyuncu
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
            window.vDoctorChoice = (idx) => {
                nightActions.doctor = idx;
                gamePhase = 'day_results';
                render();
            };

        } else if (gamePhase === 'day_results') {
            let killedIdx = null;
            if (nightActions.vampire !== null && nightActions.vampire !== nightActions.doctor) {
                killedIdx = nightActions.vampire;
                players[killedIdx].dead = true;
                message = `<span style="color:#e74c3c;">Vampir gece saldırdı ve ${killedIdx + 1}. oyuncuyu öldürdü!</span>`;
            } else if (nightActions.vampire !== null && nightActions.vampire === nightActions.doctor) {
                message = `<span style="color:#2ecc71;">Doktor harika bir iş çıkardı! Kimse ölmedi.</span>`;
            } else {
                message = "Sakin bir geceydi, kimse ölmedi.";
            }

            wrapper.innerHTML = `
                <div style="text-align:center; width:100%;">
                    <h2 style="color:#f1c40f; margin-bottom:20px;">Güneş Doğuyor! ☀️</h2>
                    <div style="background:rgba(255,255,255,0.05); padding:20px; border-radius:10px; margin-bottom:20px;">
                        ${message}
                    </div>
                    <button class="btn" style="background:#e67e22;" onclick="vGoVote()">Oylamaya Geç</button>
                </div>
            `;
            window.vGoVote = () => {
                gamePhase = 'day_vote';
                render();
            };

        } else if (gamePhase === 'day_vote') {
            const aliveVamps = players.filter(p => p.role === 'vampire' && !p.dead).length;
            const aliveTotal = players.filter(p => !p.dead).length;

            if (aliveVamps === 0) {
                showEnd('KÖYLÜLER KAZANDI! 🎉');
                return;
            }
            if (aliveVamps >= aliveTotal - aliveVamps) {
                showEnd('VAMPİRLER KAZANDI! 🧛');
                return;
            }

            wrapper.innerHTML = `
                <div style="width:100%; padding:10px;">
                    <h3 style="text-align:center; margin-bottom:10px;">Gündüz: Oylama 🗳️</h3>
                    <p style="text-align:center; font-size:0.8rem; color:#aaa; margin-bottom:20px;">Tartışın ve kimi eleyeceğinize karar verin.</p>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        ${players.map((p, i) => `
                            <button class="btn" style="padding:15px; background:${p.dead ? '#333' : '#222'}; opacity:${p.dead ? 0.5 : 1};" 
                                ${p.dead ? 'disabled' : `onclick="vVote(${i})"`}>
                                ${i + 1}. Oyuncu ${p.dead ? '(Ölü)' : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
            window.vVote = (idx) => {
                players[idx].dead = true;
                const role = players[idx].role === 'vampire' ? 'VAMPİRDİ!' : 'Köylüydü...';
                showNotification(`${idx + 1}. oyuncu elendi. O bir ${role}`, 'info');
                gamePhase = 'night_start';
                render();
            };
        }
    };

    const showEnd = (msg) => {
        container.innerHTML = `
            <div class="center-flex" style="height:100%;">
                <h1 style="text-align:center; margin-bottom:20px;">${msg}</h1>
                <button class="btn" onclick="initVampire(document.getElementById('active-game-container'))">YENİ OYUN</button>
            </div>
        `;
    };

    const setupPlayers = (count) => {
        let pool = [];
        let vCount = count < 7 ? 1 : count < 10 ? 2 : 3;
        for (let i = 0; i < vCount; i++) pool.push('vampire');
        pool.push('doctor');
        while (pool.length < count) pool.push('villager');

        pool = pool.sort(() => Math.random() - 0.5);
        players = pool.map(r => ({ role: r, dead: false }));
    };

    render();
}

function initNotes(container) {
    let notes = JSON.parse(localStorage.getItem('hn-notes') || '[]');

    const render = () => {
        container.innerHTML = '';
        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'width:100%; height:100%; display:flex; flex-direction:column; padding:10px;';
        container.appendChild(wrapper);

        wrapper.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
                <h3 style="margin:0;">Notlarım</h3>
                <button class="btn" style="background:#2ecc71; padding:8px 15px; margin:0;" onclick="nNew()">Yeni Not +</button>
            </div>
            <div style="flex:1; overflow-y:auto; scrollbar-width:none; -ms-overflow-style:none;">
                ${notes.length === 0 ? '<p style="text-align:center; color:#aaa; margin-top:50px;">Henüz not yok.</p>' :
                notes.map((n, i) => `
                        <div style="background:rgba(255,255,255,0.05); padding:15px; border-radius:12px; margin-bottom:12px; cursor:pointer; display:flex; justify-content:space-between; align-items:center;" onclick="nOpen(${i})">
                            <div style="flex:1; overflow:hidden;">
                                <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-bottom:4px;">
                                    ${n.pass ? '🔒 ' : ''}${n.text.split('\n')[0] || 'Adsız Not'}
                                </div>
                                <div style="font-size:0.75rem; color:rgba(255,255,255,0.4);">${new Date(n.id).toLocaleDateString()}</div>
                            </div>
                            <button onclick="event.stopPropagation(); nDel(${i})" style="background:none; border:none; color:rgba(231, 76, 60, 0.6); cursor:pointer; padding:10px;"><i class="fas fa-trash"></i></button>
                        </div>
                    `).reverse().join('')
            }
            </div>
        `;

        window.nNew = () => {
            const text = prompt('Notunuzu yazın:');
            if (!text) return;
            const hasPass = confirm('Bu nota şifre koymak ister misiniz?');
            let pass = null;
            if (hasPass) {
                pass = prompt('Sadece rakamlardan oluşan şifreyi girin:');
                if (!/^\d+$/.test(pass)) {
                    showNotification('Hatalı şifre formatı! Sadece sayı girmelisiniz.', 'error');
                    return;
                }
            }
            notes.push({ id: Date.now(), text, pass });
            localStorage.setItem('hn-notes', JSON.stringify(notes));
            render();
            showNotification('Not kaydedildi! ✅', 'success');
        };

        window.nOpen = (idx) => {
            const n = notes[idx];
            if (n.pass) {
                const p = prompt('Bu not şifreli. Şifreyi girin:');
                if (p !== n.pass) {
                    showNotification('Hatalı şifre! ❌', 'error');
                    return;
                }
            }
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:#0f111a; z-index:1000; padding:20px; display:flex; flex-direction:column;';
            overlay.innerHTML = `
                <div style="padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.1); margin-bottom:20px; display:flex; justify-content:space-between; align-items:center;">
                    <h3 style="margin:0;">Not Detayı</h3>
                    <button onclick="this.parentElement.parentElement.remove()" style="background:none; border:none; color:white; font-size:1.5rem; cursor:pointer;">&times;</button>
                </div>
                <div style="flex:1; overflow-y:auto; white-space:pre-wrap; font-size:1.1rem; line-height:1.6; color:rgba(255,255,255,0.9); padding-bottom:20px;">${n.text}</div>
                <button class="btn" onclick="this.parentElement.remove()" style="background:#555; width:100%;">Geri Dön</button>
            `;
            document.body.appendChild(overlay);
        };

        window.nDel = (idx) => {
            if (confirm('Bu notu silmek istediğinize emin misiniz?')) {
                notes.splice(idx, 1);
                localStorage.setItem('hn-notes', JSON.stringify(notes));
                render();
                showNotification('Not silindi.', 'info');
            }
        };
    };
    render();
}

function initBreath(container) {
    container.innerHTML = `
        <div class="center-flex">
            <div id="breath-circle" style="width:160px; height:160px; background:rgba(255,255,255,0.1); border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.4rem; color:#fff; transition: all 4s ease-in-out; border: 4px solid rgba(108, 92, 231, 0.3); box-shadow: 0 0 30px rgba(108, 92, 231, 0.2);">
                Nefes Al
            </div>
            <p id="breath-text" style="margin-top:50px; font-size:1.4rem; font-weight:500; color:#dfe6e9;">Hazır mısın?</p>
            <button class="btn" style="margin-top:40px; background:#555;" onclick="initBreath(document.getElementById('active-game-container'))">Yeniden</button>
        </div>
    `;

    const cycle = async () => {
        const circle = document.getElementById('breath-circle');
        const text = document.getElementById('breath-text');
        if (!circle) return;

        text.innerText = "Nefes Al... 😤";
        circle.style.transform = "scale(1.5)";
        circle.style.background = "rgba(108, 92, 231, 0.3)";
        await new Promise(r => setTimeout(r, 4000));

        if (!document.getElementById('breath-circle')) return;
        text.innerText = "Tut... 😶";
        await new Promise(r => setTimeout(r, 2000));

        if (!document.getElementById('breath-circle')) return;
        text.innerText = "Nefes Ver... 😌";
        circle.style.transform = "scale(1)";
        circle.style.background = "rgba(255,255,255,0.1)";
        await new Promise(r => setTimeout(r, 4000));

        if (document.getElementById('breath-circle')) cycle();
    };

    setTimeout(cycle, 1000);
}




// --- APP DEFINITION ---
const games = {
    'sudoku': { title: 'Sudoku', cat: 'brain', init: initSudoku },
    'pyramid': { title: 'Sihirli Piramit', cat: 'brain', init: initPyramid },
    'kelimece': { title: 'Kelimece', cat: 'brain', init: initKelimece },
    'vampire': { title: 'Vampir Köylü', cat: 'game', init: initVampire },
    'space': { title: 'Uzay Savaşı', cat: 'game', init: initSpace },
    'snake': { title: 'Yılan Oyunu', cat: 'game', init: initSnake },
    'flappy': { title: 'Uçan Kuş', cat: 'game', init: initFlappy },
    'whac': { title: 'Köstebek Vurmaca', cat: 'game', init: initWhac },
    '2048': { title: '2048', cat: 'brain', init: init2048 },
    'minesweeper': { title: 'Mayın Tarlası', cat: 'brain', init: initMinesweeper },
    'hangman': { title: 'Adam Asmaca', cat: 'brain', init: initHangman },
    'memory': { title: 'Hafıza Kartları', cat: 'brain', init: initMemory },
    'xox': { title: 'XOX', cat: 'brain', init: initXOX },
    'detective': { title: 'Şifre Çözücü', cat: 'brain', init: initDetective },
    'calc': { title: 'Hesap Makinesi', cat: 'tool', init: initCalc },
    'stopwatch': { title: 'Kronometre', cat: 'tool', init: initStopwatch },
    'dice': { title: 'Zar At', cat: 'tool', init: initDice },
    'coin': { title: 'Yazı Tura', cat: 'tool', init: initCoin },
    'simon': { title: 'Simon Diyor ki', cat: 'brain', init: initSimon },
    'reflex': { title: 'Refleks Testi', cat: 'game', init: initReflex },
    'guess': { title: 'Sayı Tahmin', cat: 'game', init: initGuess },
    'riddles': { title: 'Bilmeceler', cat: 'brain', init: initRiddles },
    'piano': { title: 'Mini Piyano', cat: 'game', init: initPiano },
    'spy': { title: 'Ajan (Casus)', cat: 'game', init: initSpy },
    'rps': { title: 'Taş Kağıt Makas', cat: 'game', init: initRPS },
    'notes': { title: 'Not Defteri', cat: 'tool', init: initNotes },
    'breath': { title: 'Nefes Egzersizi', cat: 'tool', init: initBreath },
};

// --- APP RENDERING & FILTERING ---

const ICONS = {
    'xox': 'fa-times',
    'detective': 'fa-user-secret',
    'vampire': 'fa-mask',
    'space': 'fa-rocket',
    'snake': 'fa-ghost',
    'memory': 'fa-brain',
    'rps': 'fa-hand-scissors',
    'hangman': 'fa-question',
    '2048': 'fa-th',
    'minesweeper': 'fa-bomb',
    'whac': 'fa-dog',
    'flappy': 'fa-feather-alt',
    'calc': 'fa-calculator',
    'dice': 'fa-dice',
    'coin': 'fa-coins',
    'stopwatch': 'fa-stopwatch',
    'simon': 'fa-gamepad',
    'reflex': 'fa-bolt',
    'guess': 'fa-sort-numeric-up',
    'riddles': 'fa-lightbulb',
    'piano': 'fa-music',
    'spy': 'fa-user-secret',
    'notes': 'fa-sticky-note',
    'breath': 'fa-lungs'
};

const GRADIENTS = [
    'linear-gradient(135deg, #ff9ff3, #feca57)',
    'linear-gradient(135deg, #ff6b6b, #ee5253)',
    'linear-gradient(135deg, #48dbfb, #0abde3)',
    'linear-gradient(135deg, #1dd1a1, #10ac84)',
    'linear-gradient(135deg, #f368e0, #ff9ff3)',
    'linear-gradient(135deg, #54a0ff, #2e86de)',
    'linear-gradient(135deg, #5f27cd, #341f97)',
    'linear-gradient(135deg, #ff9f43, #ee5253)'
];

function renderApps(filter = 'all') {
    const grid = document.getElementById('app-grid');
    if (!grid) return;
    grid.innerHTML = '';

    Object.keys(games).forEach((key, index) => {
        const game = games[key];
        if (filter !== 'all' && game.cat !== filter) return;

        const iconClass = ICONS[key] || 'fa-gamepad';
        const grad = GRADIENTS[index % GRADIENTS.length];

        const item = document.createElement('div');
        item.className = 'app-icon';
        item.onclick = () => openGame(key);
        item.innerHTML = `
            <div class="icon-bg" style="background: ${grad}">
                <i class="fas ${iconClass}"></i>
            </div>
            <span>${game.title}</span>
        `;
        grid.appendChild(item);
    });
}

window.filterApps = (category, tabEl) => {
    // Update active tab
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tabEl.classList.add('active');

    // Render
    renderApps(category);
}

// Initialize
window.onload = () => {
    renderApps('all');
    setInterval(() => {
        const d = new Date();
        const el = document.getElementById('clock');
        if (el) el.innerText = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, 1000);
};
