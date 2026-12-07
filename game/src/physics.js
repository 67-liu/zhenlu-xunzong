/**
 * physics.js
 * 南海舟楫航海动力学、风向顺逆流阻力、三档航行工况与暗沙浅滩吃水物理
 */

export const ENGINE_MODES = {
  CRUISE: 'cruise',       // 顺风巡航（古法：顺风半帆 / 现代：经济巡航）
  OVERDRIVE: 'overdrive', // 满帆急进（古法：升满帆双橹齐摇 / 现代：全速推进）
  SCIENCE: 'science'      // 测深辨色（古法：慢速投铅 / 现代：精细多波束）
};

export const MODE_SETTINGS = {
  [ENGINE_MODES.CRUISE]: {
    maxSpeed: 3.8,
    accel: 0.08,
    turnSpeed: 0.045,
    fuelDrainPerSec: 0.1,
    drag: 0.982,
    ancientDesc: '顺风巡航：借季风之力行舟，粮饷消耗平缓。',
    modernDesc: '经济巡航：柴电混动最优巡航，油耗最低。'
  },
  [ENGINE_MODES.OVERDRIVE]: {
    maxSpeed: 6.2,
    accel: 0.16,
    turnSpeed: 0.055,
    fuelDrainPerSec: 0.35,
    drag: 0.985,
    ancientDesc: '满帆急进：满升八面头帆加双橹，破浪极快，水手消耗加倍！',
    modernDesc: '全速推进：双喷水推进器满载输出，航速极高，燃料消耗激增。'
  },
  [ENGINE_MODES.SCIENCE]: {
    maxSpeed: 2.0,
    accel: 0.05,
    turnSpeed: 0.035,
    fuelDrainPerSec: 0.06,
    drag: 0.965,
    ancientDesc: '慢橹测托：放缓舟速，仔细观澜水色并投铅探底。',
    modernDesc: '精细测绘：低速航行，以保障多波束高密度扫描点云质量。'
  }
};

export function limitToSea(x, y, point = {}) {
  point.x = Math.max(80, Math.min(1720, x));
  point.y = Math.max(80, Math.min(2020, y));
  return point;
}

export function updateShipPhysics(game) {
  const { ship, keys, engineMode, tide, worldMap } = game;
  const cfg = MODE_SETTINGS[engineMode] || MODE_SETTINGS[ENGINE_MODES.CRUISE];

  // 1. 操舵转向与推进 (支持桌面键鼠坦克式操舵 + 移动端虚拟摇杆全向直觉推舵)
  let thrustPower = 0;
  const helmPower = keys.helm ? Math.hypot(keys.helm.x, keys.helm.y) : 0;

  if (helmPower > 0.05) {
    // 触屏摇杆全向操舵：摇杆推向哪边，船首平滑转向哪边并立即获得该方向推进力
    const targetAngle = Math.atan2(keys.helm.y, keys.helm.x);
    let diff = targetAngle - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, cfg.turnSpeed * 4.2);
    thrustPower = Math.min(1.1, helmPower);
  } else {
    let steer = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) steer -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) steer += 1;
    steer = Math.max(-1, Math.min(1, steer));
    ship.angle += steer * cfg.turnSpeed;

    if (keys['KeyW'] || keys['ArrowUp']) thrustPower += 1;
    if (keys['KeyS'] || keys['ArrowDown']) thrustPower -= 0.5;
  }

  // 保持角度在 -π ~ π
  while (ship.angle > Math.PI) ship.angle -= Math.PI * 2;
  while (ship.angle < -Math.PI) ship.angle += Math.PI * 2;

  if (keys['ShiftLeft'] || keys['ShiftRight'] || keys['Boost']) {
    thrustPower = Math.max(thrustPower, 0.85) * 1.35;
  }
  thrustPower = Math.max(-0.5, Math.min(1.4, thrustPower));

  // 3. 洋流与季风影响（自动顺风放舟或手动输入时微助推，停船时保持微流稳态）
  if (ship.autopilotTarget) {
    const dx = ship.autopilotTarget.x - ship.x;
    const dy = ship.autopilotTarget.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || thrustPower !== 0 || keys['KeyA'] || keys['KeyD'] || keys['ArrowLeft'] || keys['ArrowRight']) {
      if (dist < 42) {
        const targetName = game.eraCtrl.isAncient ? ship.autopilotTarget.ancientName : ship.autopilotTarget.modernName;
        game.log(ship.autopilotTarget.waypoint ? '【抵达水域】已抵达所标航点。' : `【抵达水域】已驶近【${targetName}】，可望水辨色探查。`);
      }
      ship.autopilotTarget = null;
    } else {
      const targetAngle = Math.atan2(dy, dx);
      let diff = targetAngle - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += Math.max(-cfg.turnSpeed * 1.5, Math.min(cfg.turnSpeed * 1.5, diff));
      thrustPower = 0.85;
    }
  }

  const windAngle = (115 - 90) * Math.PI / 180;
  const windForce = thrustPower !== 0 ? 0.012 : 0.002;
  ship.vx += Math.cos(windAngle) * windForce;
  ship.vy += Math.sin(windAngle) * windForce;

  // 4. 发动机/风帆推力矢量
  if (thrustPower !== 0) {
    const moveAngle = helmPower > 0.05 ? Math.atan2(keys.helm.y, keys.helm.x) : ship.angle;
    const ax = Math.cos(moveAngle) * thrustPower * cfg.accel;
    const ay = Math.sin(moveAngle) * thrustPower * cfg.accel;
    ship.vx += ax;
    ship.vy += ay;

    // 消耗粮饷/燃料
    game.resources.drainFuel(cfg.fuelDrainPerSec * (1 / 60) * Math.abs(thrustPower));
  }

  // 5. 阻力与环境阻滞（若位于暗沙且正值低潮枯水期，产生搁浅阻力与船体微损）
  let envDrag = cfg.drag;
  const nearestNode = worldMap.findNearest(ship.x, ship.y, 80);
  if (nearestNode && nearestNode.type === 'shoal' && !tide.shoalPassable) {
    envDrag *= 0.91; // 暗沙严重阻滞
    if (Math.hypot(ship.vx, ship.vy) > 1.2) {
      game.resources.damageHull(0.04);
      game.flashNotice('暗沙浅滩触底！低潮期宜缓行！');
    }
  } else if (nearestNode && nearestNode.type === 'vortex') {
    // 回鱼急流漩：切向旋力
    const dx = ship.x - nearestNode.x;
    const dy = ship.y - nearestNode.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 10 && dist < nearestNode.radius * 1.4) {
      const tangentX = -dy / dist;
      const tangentY = dx / dist;
      const spinSpeed = 0.04;
      ship.vx += tangentX * spinSpeed;
      ship.vy += tangentY * spinSpeed;
    }
  }

  ship.vx *= envDrag;
  ship.vy *= envDrag;

  // 限速
  const currentSpeed = Math.hypot(ship.vx, ship.vy);
  if (currentSpeed > cfg.maxSpeed) {
    const ratio = cfg.maxSpeed / currentSpeed;
    ship.vx *= ratio;
    ship.vy *= ratio;
  }

  // 更新位移
  limitToSea(ship.x + ship.vx, ship.y + ship.vy, ship);

  // 记录航速与尾迹
  ship.speedKnots = +(currentSpeed * 2.2).toFixed(1);
  if (currentSpeed > 0.3 && game.frameCount % 4 === 0) {
    ship.wake.push({
      x: ship.x,
      y: ship.y,
      angle: ship.angle,
      alpha: 1.0
    });
    if (ship.wake.length > 50) ship.wake.shift();
  }

  // 衰减尾迹
  for (let i = 0; i < ship.wake.length; i++) {
    ship.wake[i].alpha *= 0.981;
  }
}
