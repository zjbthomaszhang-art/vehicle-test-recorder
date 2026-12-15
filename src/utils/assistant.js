export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const n = crypto.getRandomValues(new Uint8Array(1))[0];
    return (c === 'x' ? n & 15 : (n & 3) | 8).toString(16);
  });
}

export function findVin(text) {
  for (const line of text.toUpperCase().split(/[\r\n]/)) {
    const raw = line.replace(/^\s*VIN\s*[:：#-]?\s*/, '');
    for (const value of [raw, raw.replace(/[\s-]/g, '')]) {
      const match = value.match(/(?:^|[^A-Z0-9])([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/);
      if (match) return match[1];
    }
  }
  return '';
}

export const commands = [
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
  const clean = text.toLowerCase().replace(/[\s，。,.！!?？、]/g, '').replace(/^应用反馈$/, 'app反馈');
  return commands.find(([phrase]) => phrase.toLowerCase() === clean);
}

export function beijing(ms) {
  return new Date(ms + 28800000).toISOString().replace('T', ' ').slice(0, 23);
}
