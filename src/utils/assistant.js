export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const n = crypto.getRandomValues(new Uint8Array(1))[0];
    return (c === 'x' ? n & 15 : (n & 3) | 8).toString(16);
  });
}

// Scanner candidates must have a numeric serial suffix. This is a format
// filter, not proof of authenticity or a check-digit verification.
export function isVinCandidate(value) {
  return /^[A-HJ-NPR-Z0-9]{13}\d{4}$/.test(value) && /[A-Z]/.test(value);
}

export function vinCandidates(texts) {
  const matches = new Set();
  for (const text of texts) {
    for (const line of text.toUpperCase().split(/[\r\n]/)) {
      const raw = line.replace(/^\s*VIN\s*[:：#-]?\s*/, '');
      for (const word of raw.split(/[^A-Z0-9]+/)) {
        if (isVinCandidate(word)) matches.add(word);
      }
      // Join separated characters only on a standalone VIN line. Do not
      // synthesize candidates from arbitrary neighboring words or lines.
      const joined = raw.replace(/[\s-]/g, '');
      if (isVinCandidate(joined)) matches.add(joined);
    }
  }
  return [...matches];
}

export const commands = [
  ['开启语音模式', '进入测试并允许麦克风后，说出这句以启用语音指令', '语音模式'],
  ['关闭语音模式', '回到等待唤醒状态，仅响应开启语音模式'],
  ['开始测试', '标记当前用例的开始时间', '时间标记'],
  ['车辆执行', '标记车辆动作时间，适用于有车辆节点的计时项'],
  ['App反馈', '标记应用响应时间，适用于计时和查询项'],
  ['记录问题', '开启录音，接下来口述问题现象', '问题取证'],
  ['拍照', '调用后置摄像头拍一张照片，必要时手动授权'],
  ['补充证据', '为当前草稿再拍一张照片'],
  ['结束记录', '停止录音，核对文字和照片后手动提交'],
  ['取消记录', '收起记录，保留到本机草稿箱'],
  ['下一项', '按页面的校验规则切换用例', '测试进度'],
  ['保存测试', '暂存当前进度，继续测试'],
];

export function parseCommand(text) {
  const clean = text.toLowerCase().replace(/[\s，。,.！!?？、]/g, '').replace(/^(应用|手机)反馈$/, 'app反馈');
  return commands.find(([phrase]) => phrase.toLowerCase() === clean);
}

export function beijing(ms) {
  return new Date(ms + 28800000).toISOString().replace('T', ' ').slice(0, 23);
}
