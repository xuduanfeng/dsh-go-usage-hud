// 「用量与费用」的可安装副本。
//
// 同一份逻辑已经做进 dsh-go-bridge 内建（随 HAP 的 runtime 分发，开机即有）。
// 这个包是它的可装卸版本：装到手机上能立刻看到效果，改样式发个新版本就行，
// 不必重 compose runtime、重打 HAP。两条路可以并存：内建那份默认开，这个包
// 装上只是多一份来源相同的贡献，试样式时用这个包，定稿后可以只留内建。
//
// lib/cost-banner.js 与 lib/usage-hud.js 是下面两个文件的原样副本，改动请两边同步：
//   runtime/bridge/dsh-go-bridge/lib/native/cost-banner.js
//   runtime/bridge/dsh-go-bridge/lib/native/usage-hud.js

import { createUsageHud } from './usage-hud.js';

export const name = 'dsh-go-usage-hud';

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const hud = createUsageHud(ctx);

    // 冷会话那张「缓存失效约 X 元」的卡片由桥内建提供，这里不重复注册，
    // 免得同一个输入框上方出现两张卡。
    ctx.dshGo.strip('strip', hud.strip);
    ctx.dshGo.panel('hud', hud.panel);
    if (typeof ctx.dshGo.turnNote === 'function') {
      ctx.dshGo.turnNote('turn', hud.note.data);
    }
    ctx.dshGo.on('copy', hud.copy);
  });
}
