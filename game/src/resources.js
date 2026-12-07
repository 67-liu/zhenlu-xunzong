/**
 * resources.js
 * 粮饷淡水、水密损耗、海疆更路考订绩点与妈祖神物状态管理
 */

export class Resources {
  constructor() {
    this.fuel = 100; // 粮饷淡水 / 混合动力
    this.hull = 100; // 船体水密 / 结构完整度
    this.score = 0;  // 更路考订绩点
    this.day = 1;
    this.modules = ['旱罗经', '牛油测深锤', '妈祖香灰护符', '玻璃望水桶'];
  }

  drainFuel(amount) {
    this.fuel = Math.max(0, this.fuel - amount);
  }

  damageHull(amount) {
    this.hull = Math.max(0, this.hull - amount);
  }

  repairHull(amount) {
    this.hull = Math.min(100, this.hull + amount);
  }

  refuel(amount) {
    this.fuel = Math.min(100, this.fuel + amount);
  }

  addScore(pts) {
    this.score += pts;
  }
}
