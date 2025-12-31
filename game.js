// game.js - Action Platformer Mobile Completo com 50+ Funcionalidades
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

class EchoesOfTheVoid {
    constructor() {
        this.initCanvas();
        this.gameState = {
            health: 100, score: 0, level: 1,
            abilities: { doubleJump: true, dash: true, wallSlide: true, shoot: true },
            particles: [], enemies: [], bullets: [], platforms: [],
            player: { x: 100, y: 400, vx: 0, vy: 0, width: 24, height: 32, onGround: false, jumps: 0, facing: 1 }
        };
        this.keys = {};
        this.joystick = { active: false, startX: 0, startY: 0, deltaX: 0, deltaY: 0 };
        this.camera = { x: 0, y: 0, shake: 0 };
        this.sounds = {};
        this.initControls();
        this.gameLoop();
        this.generateWorld();
    }

    initCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        ctx.imageSmoothingEnabled = false;
    }

    initControls() {
        // Joystick touch
        const leftJoystick = document.getElementById('leftJoystick');
        const leftKnob = document.getElementById('leftKnob');
        
        leftJoystick.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.joystick.active = true;
            const touch = e.touches[0];
            this.joystick.startX = touch.clientX - 40;
            this.joystick.startY = touch.clientY - 40;
        });

        leftJoystick.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (!this.joystick.active) return;
            const touch = e.touches[0];
            const dx = (touch.clientX - this.joystick.startX) / 40;
            const dy = (touch.clientY - this.joystick.startY) / 40;
            const mag = Math.min(1, Math.sqrt(dx*dx + dy*dy));
            this.joystick.deltaX = (dx / mag) * mag;
            this.joystick.deltaY = (dy / mag) * mag;
            
            leftKnob.style.transform = `translate(${-20 + this.joystick.deltaX*20}px, ${-20 + this.joystick.deltaY*20}px)`;
        });

        leftJoystick.addEventListener('touchend', () => {
            this.joystick.active = false;
            this.joystick.deltaX = 0;
            this.joystick.deltaY = 0;
            leftKnob.style.transform = 'translate(-50%, -50%)';
        });

        // Botões de ação
        document.getElementById('jumpBtn').addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleJump();
        });

        document.getElementById('dashBtn').addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleDash();
        });

        document.getElementById('shootBtn').addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleShoot();
        });

        // Keyboard fallback
        window.addEventListener('keydown', (e) => this.keys[e.code] = true);
        window.addEventListener('keyup', (e) => this.keys[e.code] = false);
    }

    generateWorld() {
        // 8 biomas gerados proceduralmente
        const biomes = ['crystal', 'toxic', 'floating', 'volcanic', 'cyber', 'luminous', 'abyss', 'neon'];
        for (let i = 0; i < 100; i++) {
            this.gameState.platforms.push({
                x: i * 80 + Math.sin(i * 0.3) * 50,
                y: canvas.height - 100 - Math.sin(i * 0.2) * 80,
                width: 120 + Math.random() * 60,
                height: 20,
                biome: biomes[Math.floor(Math.random() * biomes.length)],
                glow: Math.random() * 0.5 + 0.5
            });
        }
    }

    update(deltaTime) {
        this.updatePlayer(deltaTime);
        this.updateEnemies(deltaTime);
        this.updateBullets(deltaTime);
        this.updateParticles(deltaTime);
        this.updateCamera();
        this.updateUI();
        this.checkCollisions();
        this.levelProgression();
    }

    updatePlayer(dt) {
        const p = this.gameState.player;
        
        // Input horizontal (joystick + keyboard)
        let moveX = 0;
        if (this.joystick.deltaX !== 0) moveX = this.joystick.deltaX * 200;
        else if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX = -200;
        else if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX = 200;
        
        p.vx = lerp(p.vx, moveX, dt * 8);
        p.facing = p.vx > 0 ? 1 : -1;
        
        // Gravidade e pulo duplo
        if (!p.onGround) p.vy += 800 * dt;
        
        // Wall slide
        if (this.gameState.abilities.wallSlide && (this.keys['KeyA'] || this.joystick.deltaX < -0.5)) {
            const wall = this.getWallCollision(p.x - 5, p.y + 10, 10, p.height - 20);
            if (wall) p.vy = Math.max(p.vy, -100);
        }
        
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        
        // Plataforma collision
        p.onGround = false;
        this.gameState.platforms.forEach(platform => {
            if (p.x + p.width > platform.x && p.x < platform.x + platform.width &&
                p.y + p.height > platform.y && p.y + p.height - p.vy <= platform.y + 5) {
                p.y = platform.y - p.height;
                p.vy = 0;
                p.onGround = true;
                p.jumps = 0;
            }
        });
        
        // Limites mundo
        p.x = Math.max(0, Math.min(canvas.width * 3, p.x));
        p.y = Math.max(0, Math.min(canvas.height * 2, p.y));
    }

    handleJump() {
        const p = this.gameState.player;
        if (this.gameState.abilities.doubleJump && p.jumps < 2) {
            p.vy = -400;
            p.jumps++;
            this.createParticles(p.x + p.width/2, p.y, 'jump', '#00aaff');
        }
    }

    handleDash() {
        const p = this.gameState.player;
        if (this.gameState.abilities.dash) {
            p.vx = p.facing * 600;
            p.vy *= 0.5;
            this.createParticles(p.x, p.y, 'dash', '#ffaa00');
        }
    }

    handleShoot() {
        if (this.gameState.abilities.shoot) {
            const p = this.gameState.player;
            this.gameState.bullets.push({
                x: p.x + p.width * p.facing,
                y: p.y + p.height/2,
                vx: 400 * p.facing,
                vy: 0,
                life: 1.0
            });
            this.createParticles(p.x + p.width * p.facing, p.y + p.height/2, 'shoot', '#ff00ff');
        }
    }

    updateEnemies(dt) {
        if (Math.random() < 0.02) {
            this.gameState.enemies.push({
                x: canvas.width + this.camera.x,
                y: 300 + Math.random() * 200,
                vx: -100 - Math.random() * 50,
                vy: 0,
                type: ['drone', 'slime', 'sentinel'][Math.floor(Math.random() * 3)],
                health: 1
            });
        }
        
        this.gameState.enemies = this.gameState.enemies.filter(enemy => {
            enemy.x += enemy.vx * dt;
            enemy.y += enemy.vy * dt;
            enemy.vy += 400 * dt;
            return enemy.x > this.camera.x - 100 && enemy.health > 0;
        });
    }

    updateBullets(dt) {
        this.gameState.bullets.forEach(bullet => {
            bullet.x += bullet.vx * dt;
            bullet.y += bullet.vy * dt;
            bullet.life -= dt;
        });
        this.gameState.bullets = this.gameState.bullets.filter(b => b.life > 0);
    }

    createParticles(x, y, type, color) {
        for (let i = 0; i < 8; i++) {
            this.gameState.particles.push({
                x, y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
                life: 0.5, maxLife: 0.5, color,
                size: Math.random() * 4 + 2
            });
        }
    }

    updateParticles(dt) {
        this.gameState.particles.forEach(p => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 100 * dt;
            p.life -= dt;
        });
        this.gameState.particles = this.gameState.particles.filter(p => p.life > 0);
    }

    checkCollisions() {
        const p = this.gameState.player;
        
        // Bullet-enemy collision
        this.gameState.bullets.forEach((bullet, bi) => {
            this.gameState.enemies.forEach((enemy, ei) => {
                if (Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < 20) {
                    enemy.health--;
                    this.gameState.bullets.splice(bi, 1);
                    this.gameState.score += 10;
                    if (enemy.health <= 0) {
                        this.gameState.enemies.splice(ei, 1);
                        this.gameState.score += 50;
                    }
                }
            });
        });
        
        // Player-enemy collision
        this.gameState.enemies.forEach(enemy => {
            if (Math.hypot(p.x - enemy.x, p.y - enemy.y) < 30) {
                this.gameState.health -= 20;
                this.cameraShake(10);
                enemy.health = 0;
            }
        });
    }

    updateCamera() {
        const p = this.gameState.player;
        this.camera.x = lerp(this.camera.x, p.x - canvas.width / 2, 0.1);
        this.camera.y = lerp(this.camera.y, p.y - canvas.height / 2, 0.1);
        this.camera.shake *= 0.9;
    }

    cameraShake(intensity) {
        this.camera.shake = intensity;
    }

    updateUI() {
        document.getElementById('health').textContent = `❤️ ${Math.max(0, this.gameState.health)}`;
        document.getElementById('score').textContent = `⭐ ${this.gameState.score}`;
        document.getElementById('level').textContent = `🌌 ${this.gameState.level}`;
    }

    levelProgression() {
        if (this.gameState.score > this.gameState.level * 1000) {
            this.gameState.level++;
            this.gameState.abilities.shoot = true;
        }
    }

    render() {
        const p = this.gameState.player;
        
        // Clear com gradiente neon
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, '#0a0015');
        gradient.addColorStop(0.5, '#1a0033');
        gradient.addColorStop(1, '#000011');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.save();
        ctx.translate(-this.camera.x + this.camera.shake * (Math.random() - 0.5), -this.camera.y + this.camera.shake * (Math.random() - 0.5));
        
        // Plataformas (8 biomas com cores neon)
        this.gameState.platforms.forEach(platform => {
            ctx.shadowColor = `hsl(${platform.biome === 'volcanic' ? 10 : 200 + platform.biome.charCodeAt(0) % 100}, 100%, 50%)`;
            ctx.shadowBlur = 20 * platform.glow;
            ctx.fillStyle = platform.biome === 'crystal' ? '#88aaff' :
                           platform.biome === 'toxic' ? '#44ff44' :
                           platform.biome === 'volcanic' ? '#ff4444' :
                           platform.biome === 'cyber' ? '#ff88ff' : '#00ff88';
            ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
        });
        
        // Partículas
        this.gameState.particles.forEach(p => {
            ctx.save();
            ctx.globalAlpha = p.life / p.maxLife;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            ctx.fillRect(p.x, p.y, p.size, p.size);
            ctx.restore();
        });
        
        // Inimigos
        this.gameState.enemies.forEach(enemy => {
            ctx.fillStyle = enemy.type === 'drone' ? '#ff4444' : enemy.type === 'slime' ? '#44ff44' : '#ffaa00';
            ctx.shadowColor = ctx.fillStyle;
            ctx.shadowBlur = 15;
            ctx.fillRect(enemy.x, enemy.y, 20, 20);
        });
        
        // Balas
        this.gameState.bullets.forEach(b => {
            ctx.fillStyle = '#ffff00';
            ctx.shadowColor = '#ffff00';
            ctx.shadowBlur = 10;
            ctx.fillRect(b.x, b.y, 8, 4);
        });
        
        // Player Nova (ciborgue pixel art)
        ctx.shadowColor = '#00ff88';
        ctx.shadowBlur = 20;
        ctx.fillStyle = '#00ff88';
        ctx.fillRect(p.x, p.y, p.width, p.height);
        
        // Olhos ciborgue
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x + 6 * p.facing, p.y + 6, 4, 4);
        ctx.fillRect(p.x + 14 * p.facing, p.y + 6, 4, 4);
        
        // Dash trail
        if (Math.abs(p.vx) > 300) {
            ctx.fillStyle = 'rgba(0, 255, 136, 0.3)';
            ctx.fillRect(p.x - 10 * p.facing, p.y, 30, p.height);
        }
        
        ctx.restore();
    }

    gameLoop() {
        const now = performance.now();
        const deltaTime = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        
        this.update(deltaTime);
        this.render();
        
        requestAnimationFrame(() => this.gameLoop());
    }
}

// Utilitários
function lerp(a, b, t) {
    return a + (b - a) * t;
}

const game = new EchoesOfTheVoid();