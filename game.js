import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // Sky blue background

// Camera
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5;
camera.position.y = 2;


// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true; // Enable shadows
document.body.appendChild(renderer.domElement);

// Player Controller
const controls = new PointerLockControls(camera, renderer.domElement);
scene.add(controls.getObject());

// Raycaster for shooting
const raycaster = new THREE.Raycaster();

document.addEventListener('click', () => {
    if (controls.isLocked && weaponCooldown <= 0 && currentAmmo > 0) {
        const currentWeaponStats = weapons[currentWeapon];
        weaponCooldown = currentWeaponStats.fireRate;
        currentAmmo--;

        // Shoot a bullet
        raycaster.setFromCamera({ x: 0, y: 0 }, camera);
        const allEnemies = zombies.map(z => z.mesh);
        if (boss) {
            allEnemies.push(boss.mesh);
        }
        const intersects = raycaster.intersectObjects(allEnemies);

        for (let i = 0; i < intersects.length; i++) {
            if (intersects[i].distance > currentWeaponStats.range) continue;

            const intersectedObject = intersects[i].object;

            if (boss && intersectedObject === boss.mesh) {
                boss.takeDamage(currentWeaponStats.damage);
                break;
            } else {
                const zombie = zombies.find(z => z.mesh === intersectedObject);
                if (zombie) {
                    zombie.takeDamage(currentWeaponStats.damage);
                    break;
                }
            }
        }
    } else if (!controls.isLocked) {
        controls.lock();
    }
});

const keys = {};
document.addEventListener('keydown', (event) => {
    keys[event.code] = true;

    // Open/close shop
    if (event.code === 'KeyB') {
        if (shopUI.style.display === 'none') {
            shopUI.style.display = 'block';
            controls.unlock();
        } else {
            shopUI.style.display = 'none';
            controls.lock();
        }
    }

    // Switch weapons
    if (event.code === 'Digit1') switchWeapon('melee');
    if (event.code === 'Digit2') switchWeapon('pistol');
    if (event.code === 'Digit3') switchWeapon('rifle');

    // Reload
    if (event.code === 'KeyR') {
        reload();
    }
});
document.addEventListener('keyup', (event) => {
    keys[event.code] = false;
});

// Game state variables
let playerHealth = 100;
let currency = 0;
let kills = 0;
let wave = 1;
let zombiesToSpawn = 5;
let gameOver = false;
let ownedWeapons = ['melee'];
let currentWeapon = 'melee';
let weaponCooldown = 0;

// Weapon Properties
const weapons = {
    melee: { damage: 50, range: 2, fireRate: 0.5, model: new THREE.BoxGeometry(0.1, 0.1, 0.5), ammo: Infinity, magSize: Infinity },
    pistol: { damage: 25, range: 50, fireRate: 0.2, model: new THREE.BoxGeometry(0.2, 0.2, 0.7), ammo: 60, magSize: 12 },
    rifle: { damage: 50, range: 100, fireRate: 0.1, model: new THREE.BoxGeometry(0.2, 0.2, 1.2), ammo: 90, magSize: 30 }
};
let currentAmmo = weapons.melee.magSize;

// UI Elements
const healthUI = document.getElementById('health');
const ammoUI = document.getElementById('ammo');
const waveUI = document.getElementById('wave');
const killsUI = document.getElementById('kills');
const currencyUI = document.getElementById('currency');
const shopUI = document.getElementById('shop');
const gameOverUI = document.getElementById('game-over');
const mainMenuUI = document.getElementById('main-menu');
const ui = document.getElementById('ui');
const startButton = document.getElementById('start-button');
const finalWaveUI = document.getElementById('final-wave');
const finalKillsUI = document.getElementById('final-kills');
const restartButton = document.getElementById('restart-button');

restartButton.addEventListener('click', () => {
    location.reload();
});

// Shop and weapon buying
document.getElementById('buy-pistol').addEventListener('click', () => buyWeapon('pistol', 100));
document.getElementById('buy-rifle').addEventListener('click', () => buyWeapon('rifle', 500));
document.getElementById('buy-melee').addEventListener('click', () => buyWeapon('melee', 50));

function buyWeapon(weapon, price) {
    if (currency >= price && !ownedWeapons.includes(weapon)) {
        currency -= price;
        ownedWeapons.push(weapon);
        switchWeapon(weapon);
        alert(`${weapon} purchased!`);
    } else {
        alert('Not enough money or weapon already owned!');
    }
}

function switchWeapon(weaponName) {
    if (ownedWeapons.includes(weaponName)) {
        currentWeapon = weaponName;
        weapon.geometry.dispose();
        weapon.geometry = weapons[weaponName].model;
        currentAmmo = weapons[currentWeapon].magSize; // Reset ammo on switch
        console.log("Switched to", weaponName);
    }
}

function reload() {
    const currentWeaponStats = weapons[currentWeapon];
    if (currentWeaponStats.ammo > 0) {
        const ammoToReload = Math.min(currentWeaponStats.magSize - currentAmmo, currentWeaponStats.ammo);
        currentWeaponStats.ammo -= ammoToReload;
        currentAmmo += ammoToReload;
    }
}


// Player movement variables
const moveSpeed = 0.1;

// Placeholder weapon
const weaponMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
const weapon = new THREE.Mesh(weapons[currentWeapon].model, weaponMaterial);
weapon.castShadow = true;
weapon.position.set(0.5, -0.3, -1);
camera.add(weapon); // Attach weapon to camera

// Ground
const groundGeometry = new THREE.PlaneGeometry(100, 100);
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x808080 });
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true; // Allow ground to receive shadows
scene.add(ground);

// Zombie
const zombies = [];
let boss = null;
const zombieSpeed = 0.05;

class Boss {
    constructor() {
        this.health = 500;
        const geometry = new THREE.CylinderGeometry(1, 1, 4, 16);
        const material = new THREE.MeshStandardMaterial({ color: 0xff0000 });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.castShadow = true; // Enable shadow casting
        this.mesh.position.y = 2;

        // Spawn at random location
        this.mesh.position.x = (Math.random() - 0.5) * 50;
        this.mesh.position.z = (Math.random() - 0.5) * 50;

        scene.add(this.mesh);
    }

    update(playerPosition) {
        // Boss movement
        const direction = playerPosition.clone().sub(this.mesh.position).normalize();
        this.mesh.position.add(direction.multiplyScalar(zombieSpeed * 0.8));
        this.mesh.lookAt(playerPosition);

        // Check for player collision
        if (this.mesh.position.distanceTo(playerPosition) < 2) {
            playerHealth -= 0.5;
            console.log("Player Health:", playerHealth);
        }
    }

    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            scene.remove(this.mesh);
            kills++;
            currency += 100; // Award $100 for killing a boss
            boss = null;
        }
    }
}

class Zombie {
    constructor() {
        this.health = 100;
        const geometry = new THREE.CylinderGeometry(0.5, 0.5, 2, 16);
        const material = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.castShadow = true; // Enable shadow casting
        this.mesh.position.y = 1;

        // Spawn at random location
        this.mesh.position.x = (Math.random() - 0.5) * 50;
        this.mesh.position.z = (Math.random() - 0.5) * 50;

        scene.add(this.mesh);
    }

    update(playerPosition) {
        // Zombie movement
        const direction = playerPosition.clone().sub(this.mesh.position).normalize();
        this.mesh.position.add(direction.multiplyScalar(zombieSpeed));
        this.mesh.lookAt(playerPosition);

        // Check for player collision
        if (this.mesh.position.distanceTo(playerPosition) < 1.5) {
            playerHealth -= 0.1;
            console.log("Player Health:", playerHealth);
        }
    }

    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            scene.remove(this.mesh);
            const index = zombies.indexOf(this);
            if (index > -1) {
                zombies.splice(index, 1);
            }
            kills++;
            currency += 10; // Award $10 for each kill
            zombiesToSpawn--;
        }
    }
}

function startWave() {
    waveUI.innerText = `Wave: ${wave}`;

    if (wave % 5 === 0) {
        // Boss wave
        waveUI.innerText += " - BOSS FIGHT!";
        boss = new Boss();
        zombiesToSpawn = 0; // No regular zombies on boss waves
    } else {
        // Regular wave
        zombiesToSpawn = wave * 5;
        for (let i = 0; i < zombiesToSpawn; i++) {
            zombies.push(new Zombie());
        }
    }
}

// Lighting
const ambientLight = new THREE.AmbientLight(0x404040); // soft white light
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(10, 20, 5);
directionalLight.castShadow = true; // Enable shadow casting
scene.add(directionalLight);


const clock = new THREE.Clock();

function animate() {
    if (gameOver) return;

    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    if (weaponCooldown > 0) {
        weaponCooldown -= delta;
    }

    // Update UI
    healthUI.innerText = `Health: ${Math.max(0, Math.ceil(playerHealth))}`;
    killsUI.innerText = `Kills: ${kills}`;
    currencyUI.innerText = `Money: $${currency}`;
    const currentWeaponStats = weapons[currentWeapon];
    if (currentWeaponStats.ammo === Infinity) {
        ammoUI.innerText = 'Ammo: ∞';
    } else {
        ammoUI.innerText = `Ammo: ${currentAmmo} / ${currentWeaponStats.ammo}`;
    }

    // Game Over Check
    if (playerHealth <= 0) {
        gameOver = true;
        gameOverUI.style.display = 'block';
        finalWaveUI.innerText = wave;
        finalKillsUI.innerText = kills;
        controls.unlock();
        return;
    }

    // Wave Progression
    if (zombies.length === 0 && boss === null) {
        wave++;
        startWave();
    }

    // Player movement
    if (keys['KeyW']) {
        controls.moveForward(moveSpeed);
    }
    if (keys['KeyS']) {
        controls.moveForward(-moveSpeed);
    }
    if (keys['KeyA']) {
        controls.moveRight(-moveSpeed);
    }
    if (keys['KeyD']) {
        controls.moveRight(moveSpeed);
    }

    // Update enemies
    const playerPosition = controls.getObject().position;
    zombies.forEach(zombie => {
        zombie.update(playerPosition);
    });
    if (boss) {
        boss.update(playerPosition);
    }

    renderer.render(scene, camera);
}

startButton.addEventListener('click', () => {
    mainMenuUI.style.display = 'none';
    ui.style.display = 'block';
    console.log('Game UI display set to block.'); // Debugging line
    controls.lock();
    animate();
    startWave();
});