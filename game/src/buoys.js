/**
 * buoys.js
 * 古法「撒浮子探流」⇄ 现代「无人海洋观测浮标」投放与洋流漂移采样
 */

export class BuoyManager {
  constructor() {
    this.buoys = [];
    this.maxBuoys = 8;
  }

  deploy(game) {
    if (this.buoys.length >= this.maxBuoys) {
      this.buoys.shift(); // 淘汰最早的一枚
    }

    const { ship, eraCtrl } = game;
    const isAncient = eraCtrl.isAncient;

    // 根据洋流略带漂移
    const buoy = {
      x: ship.x,
      y: ship.y,
      vx: (Math.random() - 0.5) * 0.2 + 0.15, // 向东南顺流微移
      vy: (Math.random() - 0.5) * 0.2 + 0.1,
      era: eraCtrl.current,
      age: 0,
      maxAge: 3600 // 存在 60 秒
    };

    this.buoys.push(buoy);
    game.resources.addScore(25);
    game.renderer.markWater(ship.x, ship.y);
    game.flashNotice((isAncient ? '浮子入水' : '观测浮标已投放') + ' · 在海 ' + this.buoys.length + ' 枚 · 绩点 +25');

    if (game.audio) {
      game.audio.playSplash(isAncient);
    }

    const msg = isAncient
      ? '【撒浮子探流】将系有红绳之轻木浮子抛入海中，以木浮漂移迟速测得当前流速约二节半。'
      : '【投放无人浮标】自主温盐深微型剖面浮标展开天线，北斗卫星通道握手成功，开始采集表层流场。';
    game.log(msg);
  }

  update(dt) {
    for (let i = this.buoys.length - 1; i >= 0; i--) {
      const b = this.buoys[i];
      b.x += b.vx;
      b.y += b.vy;
      b.age += dt;
      if (b.age > b.maxAge) {
        this.buoys.splice(i, 1);
      }
    }
  }
}
