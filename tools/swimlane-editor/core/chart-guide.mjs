/* Which chart for which question, how to fill it in, and what to look at before handing it over. Text for people and for the MCP server.
   The rules are the common ones of data presentation, put in our own words; they follow the notes the owner made from
   "Storytelling with Data", "Let's Practice!" and "Storytelling with You" (Cole Nussbaumer Knaflic). No text of the books is kept here. */
import { CHART, CHART_CATS } from './charts.mjs';
import { parseNum } from './text.mjs';

// use = the question it answers, not = when another one is better, read = how to read or present it
export const CHART_USE = {
  column: { use: 'So sánh vài nhóm có thứ tự hoặc tên ngắn (quý, năm), nhiều nhất 2 đến 3 chuỗi.', not: 'Tên dài hoặc trên 8 nhóm: dùng bar. Nhiều kỳ liên tiếp: dùng line.', read: 'So chiều cao từ gốc 0. Trục luôn bắt đầu từ 0.' },
  bar: { use: 'Xếp hạng, so sánh nhiều nhóm hoặc tên dài (khách hàng, khoản mục). Lựa chọn an toàn nhất khi so sánh.', not: 'Số liệu theo thời gian: dùng line hoặc column.', read: 'Đọc từ trên xuống, thanh dài nhất trước. Để sort bật, trừ khi nhóm có thứ tự riêng.' },
  stack: { use: 'Tổng thay đổi ra sao và gồm những phần nào, tối đa 4 đến 5 phần.', not: 'Cần so chính xác từng phần ở giữa: dùng column nhiều chuỗi hoặc tách biểu đồ.', read: 'So được tổng và phần nằm sát trục; phần ở giữa khó so. Đặt phần quan trọng nhất ở cột số đầu tiên.' },
  barstack: { use: 'Như stack, khi tên nhóm dài.', not: 'Chỉ cần tỷ trọng: dùng bar100.', read: 'So tổng và phần sát trục trái.' },
  stack100: { use: 'Cơ cấu thay đổi qua các kỳ.', not: 'Người xem cần biết tổng tăng hay giảm: dùng stack, vì cột nào cũng cao bằng nhau.', read: 'So phần dưới cùng và phần trên cùng giữa các cột.' },
  bar100: { use: 'Cơ cấu của nhiều nhóm, kết quả khảo sát theo mức đồng ý.', not: 'Các nhóm có cỡ mẫu rất khác nhau mà không ghi chú.', read: 'So phần sát mép trái và mép phải giữa các dòng.' },
  combo: { use: 'Một số tuyệt đối đi cùng một tỷ lệ theo cùng các kỳ (doanh thu và tỷ suất).', not: 'Hai số không liên quan: vẽ hai biểu đồ.', read: 'Hai ô xếp chồng dùng chung trục thời gian, mỗi ô một trục số, nên không bị nhầm trục.' },
  mirror: { use: 'Đối chiếu đúng hai phía theo cùng danh sách (thu và chi, nam và nữ).', not: 'Cần thấy chênh lệch: dùng dumbbell.', read: 'So độ dài hai bên từ trục giữa.' },
  line: { use: 'Xu hướng theo thời gian, từ 4 kỳ trở lên, tối đa 4 đường.', not: 'Nhóm không có thứ tự: dùng bar. Trên 4 đường: tách nhiều biểu đồ nhỏ.', read: 'Đọc độ dốc, đỉnh, đáy và điểm cuối. Trục có thể không từ 0, khi đó nên ghi rõ.' },
  area: { use: 'Khối lượng của một chuỗi theo thời gian.', not: 'Nhiều chuỗi chồng lấp: dùng line.', read: 'Đọc như đường, phần tô nhấn độ lớn. Trục từ 0.' },
  areastack: { use: 'Tổng và các phần theo nhiều kỳ, tối đa 4 phần.', not: 'Cần theo dõi riêng từng phần: dùng line.', read: 'Mép trên là tổng; chỉ phần dưới cùng đọc được xu hướng riêng.' },
  candle: { use: 'Giá mở, cao, thấp, đóng cửa theo phiên.', not: 'Người xem không quen thị trường: dùng line với giá đóng cửa.', read: 'Thân nến là giá mở và đóng, râu là cao nhất và thấp nhất.' },
  control: { use: 'Theo dõi một chỉ số có ổn định không, tìm điểm bất thường (SPC).', not: 'Dưới khoảng 10 lần đo: giới hạn chưa đáng tin.', read: 'Điểm ngoài giới hạn là bất thường, cần tìm nguyên nhân. Trong giới hạn là dao động thường.' },
  pie: { use: 'Một tổng chia 2 đến 4 phần rất khác nhau, người xem chỉ cần thấy phần lớn nhất.', not: 'Hầu hết trường hợp: bar hoặc segment dễ so hơn. Không dùng để so hai kỳ.', read: 'Các phần cộng lại đúng 100%.' },
  donut: { use: 'Như pie.', not: 'Như pie; góc và cung khó so hơn độ dài.', read: 'Các phần cộng lại đúng 100%.' },
  segment: { use: 'Cơ cấu của một tổng, tối đa 6 phần, thay cho hình tròn.', not: 'Nhiều kỳ hoặc nhiều nhóm: dùng bar100.', read: 'So độ dài các đoạn trên cùng một thanh.' },
  treemap: { use: 'Tỷ trọng của nhiều mục có nhóm cha, từ khoảng 10 mục.', not: 'Dưới 8 mục: dùng bar.', read: 'Ô càng lớn tỷ trọng càng cao; để nhìn tổng thể, không để so chính xác.' },
  waterfall: { use: 'Giải thích từ số đầu tới số cuối qua các khoản tăng, giảm (doanh thu tới lợi nhuận, số dư đầu tới cuối kỳ).', not: 'Các khoản không cộng trừ được với nhau.', read: 'Đi từ trái sang phải; mỗi khối bắt đầu ở chỗ khối trước kết thúc.' },
  pareto: { use: 'Tìm số ít nguyên nhân gây ra phần lớn vấn đề.', not: 'Các nguyên nhân gần bằng nhau: dùng bar.', read: 'Xem đường cộng dồn chạm khoảng 80% ở nguyên nhân thứ mấy.' },
  funnel: { use: 'Số còn lại qua các bước nối tiếp, mỗi bước là phần của bước trước.', not: 'Các bước không theo thứ tự: dùng bar.', read: 'Tìm bước rơi nhiều nhất.' },
  dumbbell: { use: 'Chênh lệch giữa hai mốc của nhiều nhóm (trước và sau, kế hoạch và thực tế).', not: 'Trên hai mốc: dùng line.', read: 'Độ dài đoạn nối là mức thay đổi.' },
  scatter: { use: 'Quan hệ giữa hai số đo, mỗi điểm một đối tượng.', not: 'Dưới khoảng 8 điểm: dùng bảng.', read: 'Nhìn dáng đám điểm và điểm lạc. Đi cùng nhau chưa phải là nguyên nhân.' },
  bubble: { use: 'Như scatter, thêm số đo thứ ba bằng cỡ bóng.', not: 'Cần so chính xác số thứ ba: diện tích khó so.', read: 'Đọc vị trí trước, cỡ bóng sau.' },
  radar: { use: 'So hồ sơ năng lực với yêu cầu, cùng thang điểm, tối đa 2 chuỗi.', not: 'Người xem cần so chính xác: dùng dumbbell hoặc bar.', read: 'Chỗ hai đường cách xa nhau là chênh lệch.' },
  heatmap: { use: 'Bảng hai chiều nhiều số, cần thấy chỗ cao và thấp.', not: 'Cần so chính xác vài số: dùng bar.', read: 'Màu càng đậm số càng lớn.' },
  sankey: { use: 'Dòng tiền, dòng hàng chia và gộp từ nguồn tới đích.', not: 'Trên khoảng 15 dòng chảy: gộp bớt.', read: 'Bề rộng dải là độ lớn.' },
  histogram: { use: 'Một số đo phân bố thế nào, tập trung ở khoảng nào.', not: 'Dưới khoảng 20 số đo.', read: 'Cột cao là khoảng hay gặp; đuôi dài là trường hợp cá biệt.' },
  box: { use: 'So phân bố của vài nhóm.', not: 'Người xem không quen thống kê: dùng bar với trung vị.', read: 'Vạch giữa là trung vị, hộp chứa một nửa số đo, điểm rời là giá trị lạ.' },
  kpi: { use: 'Một đến năm con số quan trọng nhất, kèm kỳ trước hoặc mục tiêu.', not: 'Cần thấy diễn biến: thêm line bên dưới.', read: 'Số lớn là hiện tại, dòng nhỏ là so với kỳ trước. Cột cuối ghi "không" nếu tăng là xấu.' },
  gauge: { use: 'Một chỉ tiêu so với mức lớn nhất, khi được yêu cầu kiểu đồng hồ.', not: 'Nhiều chỉ tiêu: dùng bullet, gọn và dễ so hơn.', read: 'Kim so với vạch mục tiêu.' },
  bullet: { use: 'Thực hiện so với kế hoạch của nhiều chỉ tiêu.', not: 'Theo dõi qua thời gian: dùng line có đường mục tiêu (ref).', read: 'Thanh chạm hoặc vượt vạch là đạt.' },
  breakeven: { use: 'Tìm sản lượng hòa vốn từ định phí, giá bán, biến phí.', not: 'Nhiều mặt hàng có biên lãi khác nhau.', read: 'Giao điểm hai đường là điểm hòa vốn; bên phải là có lãi.' },
};

const plain = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const TIME = /^(t|th|thang|q|quy|nam|tuan|ngay|ky|fy)[ ./-]*([0-9]+|[ivx]+)\b|^(19|20)\d\d$|^\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?$|^\d{1,2}[/-](19|20)\d\d$|^(19|20)\d\d[/-]\d{1,2}/;
const blank = (v) => String(v ?? '').trim() === '';
const allOf = (r) => r.map((_, i) => i), after = (n) => (r) => allOf(r).slice(n), only = (...l) => (r) => l.filter((i) => i < r.length);
const NUMS = { waterfall: only(1), sankey: only(2), kpi: only(1, 2, 3), breakeven: only(1), pie: only(1), donut: only(1), segment: only(1), treemap: only(1), funnel: only(1), pareto: only(1), scatter: only(1, 2), bubble: only(1, 2, 3), histogram: allOf, box: allOf };   // which columns hold numbers; the others: all but the first
const numsOf = (id) => NUMS[id] || after(1), noHead = (id) => !!CHART[id]?.cols, PIES = ['pie', 'donut'];

/* Numbers written by a program: 1.234 as text would read as one thousand, so decimals are written the Vietnamese way and never with exactly three digits. */
export const cellText = (v) => { if (typeof v !== 'number') return v === null || v === undefined ? '' : String(v); if (!Number.isFinite(v)) return ''; let t = String(+v.toFixed(6)); if (/e/.test(t)) t = v.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); const [a, b] = t.split('.'); return b ? a + ',' + (b.length === 3 ? b + '0' : b) : a; };

export function chartHelp(id) {
  const k = CHART[id], u = CHART_USE[id]; if (!k) return '';
  return `${id} (${k.name}, nhóm ${CHART_CATS[k.cat]})\nDùng khi: ${u.use}\nKhông nên: ${u.not}\nCách đọc: ${u.read}\nBảng số (rows): ${k.cols ? 'không có dòng tiêu đề, các cột: ' + k.cols.join(' | ') : 'dòng đầu là tiêu đề'}. ${k.hint}\nVí dụ: ${JSON.stringify(k.sample.rows.slice(0, 4))}\nTùy chọn (options): ${k.opts.filter((o) => o.f !== 'unit' && o.f !== 'note').map((o) => o.f + ' = ' + o.label + (o.list ? ' (' + o.list.map((l) => l[0]).join('|') + ')' : '')).join('; ') || 'không có'}. unit và note đặt riêng.`;
}
export const chartTable = () => Object.entries(CHART_CATS).map(([c, name]) => name + ':\n' + Object.values(CHART).filter((k) => k.cat === c).map((k) => `  ${k.id} (${k.name}): ${CHART_USE[k.id].use}`).join('\n')).join('\n');
export const CHART_RULES = `Trước khi vẽ: ai xem, họ cần quyết định gì, một câu kết luận muốn họ nhớ.
1. Chọn loại theo câu hỏi: xu hướng dùng line; so sánh, xếp hạng dùng bar; cơ cấu dùng segment, bar100; một hai con số dùng kpi; giải thích tăng giảm dùng waterfall; kế hoạch và thực hiện dùng bullet.
2. Tiêu đề nói kết luận, có số: "Chi phí quản lý tăng 12% trong quý IV", không chỉ "Chi phí quản lý".
3. Mỗi biểu đồ trả lời một câu hỏi. Bỏ chuỗi không phục vụ câu hỏi đó; quá 4 chuỗi thì tách.
4. Ghi đơn vị (unit) và nguồn, kỳ số liệu (note). Không bịa số: thiếu thì hỏi hoặc ghi rõ là số minh họa.
5. Một màu cho một ý nghĩa trên cả trang. Muốn nhấn một biểu đồ thì để các biểu đồ khác màu xám (tone #5f6b7a).
6. Trang tổng hợp: kpi ở trên cùng, xu hướng ở giữa, chi tiết theo nhóm bên dưới; 4 đến 6 khối là đủ.
7. Xem lại: mắt nhìn vào đâu trước tiên, đó có phải ý chính không.`;

const GOALS = [   // [charts, best first; words of the question; reason]
  [['waterfall'], /tu .+ (den|toi|ra) |tang giam|bien dong (tu|loi nhuan|so du)|giai thich|anh huong|cau thanh loi nhuan|dau ky|cuoi ky/, 'giải thích từ số đầu tới số cuối'],
  [['breakeven'], /hoa von|break.?even/, 'tìm điểm hòa vốn'],
  [['pareto'], /pareto|80.?20|nguyen nhan (chinh|chu yeu|nao)|loi nao/, 'tìm ít nguyên nhân gây phần lớn vấn đề'],
  [['funnel'], /pheu|chuyen doi|roi rung|qua cac (buoc|giai doan)/, 'số còn lại qua từng bước'],
  [['bullet', 'dumbbell'], /ke hoach|muc tieu|chi tieu|hoan thanh|kpi dat|ngan sach/, 'thực hiện so với kế hoạch'],
  [['dumbbell', 'column'], /truoc (va|voi|,)? ?sau|hai (moc|thoi diem|ky|nam)|cung ky|chenh lech/, 'chênh lệch giữa hai mốc'],
  [['sankey'], /dong (tien|chay|hang)|di dau|tu dau/, 'dòng chảy từ nguồn tới đích'],
  [['control', 'line'], /kiem soat|on dinh|bat thuong|spc|vuot gioi han/, 'tìm điểm ngoài dao động thường'],
  [['line', 'area'], /xu huong|dien bien|theo (thang|quy|nam|tuan|ngay|thoi gian)|qua cac (thang|quy|nam|ky)|du bao|tang truong/, 'xu hướng theo thời gian'],
  [['segment', 'bar100', 'stack100'], /co cau|ty trong|ty le|phan tram|chiem|thanh phan|gom nhung/, 'cơ cấu của một tổng'],
  [['bar100'], /khao sat|hai long|dong y|likert/, 'kết quả khảo sát theo mức'],
  [['scatter', 'bubble'], /quan he|tuong quan|anh huong giua|phu thuoc/, 'quan hệ giữa hai số đo'],
  [['histogram', 'box'], /phan bo|phan phoi|tan suat|bao nhieu lan|dao dong trong khoang/, 'phân bố của một số đo'],
  [['heatmap'], /theo gio|theo thu|hai chieu|mat do|ma tran/, 'chỗ cao và thấp trong bảng hai chiều'],
  [['radar'], /nang luc|ky nang|danh gia nhieu mat/, 'hồ sơ nhiều tiêu chí'],
  [['kpi'], /con so chinh|tong quan|chi so chinh|the chi so|kpi/, 'vài con số quan trọng nhất'],
  [['candle'], /co phieu|chung khoan|gia mo cua/, 'giá theo phiên'],
  [['bar', 'column'], /so sanh|xep hang|cao nhat|thap nhat|top|nhieu nhat|it nhat|lon nhat|theo (khach|nhom|chi nhanh|san pham|nhan vien|bo phan|khoan muc)/, 'so sánh, xếp hạng các nhóm'],
];
export function suggestCharts(goal, rows) {   // → [{id, why}], best first; rows with a heading line
  const g = ' ' + plain(goal).replace(/\s+/g, ' ') + ' ', score = new Map(), why = new Map(), add = (id, n, t) => { score.set(id, (score.get(id) || 0) + n); if (!why.has(id)) why.set(id, t); };
  for (const [ids, re, t] of GOALS) if (re.test(g)) ids.forEach((id, i) => add(id, 5 - i * 1.5, t));
  const body = (rows || []).slice(1).filter((r) => Array.isArray(r) && r.some((v) => !blank(v)));
  if (body.length) {
    const cats = body.map((r) => plain(r[0]).trim()), n = Math.max(...rows.map((r) => (Array.isArray(r) ? r.length : 0))) - 1, time = cats.filter((c) => TIME.test(c)).length >= cats.length * .7, long = Math.max(...cats.map((c) => c.length)) > 14;
    if (n >= 1 && time && body.length >= 4) { add('line', 3, 'cột đầu là các kỳ thời gian'); if (n === 1) add('area', 1, 'một chuỗi theo thời gian'); }
    else if (n >= 1 && time) add('column', 3, 'ít kỳ, so từng kỳ'); else if (n === 2 && body.length >= 3) { add('dumbbell', 1.5, 'mỗi nhóm có hai số'); add('bar', 1, 'so sánh các nhóm'); } else if (n >= 1) add('bar', 2.5, long ? 'tên nhóm dài' : 'so sánh các nhóm');
    if (time) for (const id of ['segment', 'pie', 'bar']) if (score.has(id)) add(id, -2, ''); if (n > 1) { if (score.has('segment')) add('segment', -3, ''); } else for (const id of ['bar100', 'stack100', 'dumbbell', 'bullet', 'scatter', 'heatmap']) if (score.has(id)) add(id, -4, '');
  }
  if (!score.size) add('bar', 1, 'chưa rõ câu hỏi; thanh ngang là lựa chọn an toàn để so sánh');
  return [...score].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => ({ id, why: why.get(id) }));
}

const SAYS = /\d|(^| )(tang|giam|cao|thap|vuot|chiem|dat|hon|kem|nhat|gap|chua|khong|can|lo|lai|cham|nhanh|on dinh|du|thieu|hut|lech|dan dau|cai thien|xau|tot|con|mat|phan lon|chu yeu|khi|nen|phai)( |$)/;
const same = (a, b) => JSON.stringify((a || []).map((r) => [].concat(r).map(String))) === JSON.stringify((b || []).map((r) => [].concat(r).map(String)));
export function checkChart(s) {   // an object of type "chart" → [{level: 1 wrong, 2 look at it, 3 advice, text}]
  const out = [], add = (level, text) => out.push({ level, text }), id = s.chart, k = CHART[id]; if (!k) { add(1, 'Không có loại biểu đồ "' + id + '"'); return out; }
  const rows = s.data?.rows || [], o = s.opts || {}, title = String(s.text ?? '').trim(), body = (noHead(id) ? rows : rows.slice(1)).filter((r) => r.some((v) => !blank(v)));
  if (same(rows, k.sample.rows)) add(2, 'Vẫn là số liệu mẫu, chưa thay bằng số thật');
  const wrong = []; for (const r of body) for (const c of numsOf(id)(r)) if (!blank(r[c]) && parseNum(r[c]) === null) wrong.push(String(r[c])); if (wrong.length) add(1, 'Ô không đọc được thành số: ' + wrong.slice(0, 4).map((t) => '"' + t + '"').join(', '));
  const val = (r, c) => parseNum(r[c]), cats = body.map((r) => plain(r[0]).trim()), series = Math.max(0, ...rows.map((r) => r.length)) - 1, times = cats.length > 1 && cats.filter((c) => TIME.test(c)).length >= cats.length * .7;
  if ([...PIES, 'segment', 'treemap', 'funnel', 'pareto'].includes(id) && body.some((r) => val(r, 1) < 0)) add(1, 'Có số âm, ' + k.name.toLowerCase() + ' không thể hiện được: dùng bar hoặc waterfall');
  if (['stack100', 'bar100', 'areastack'].includes(id) && body.some((r) => numsOf(id)(r).some((c) => val(r, c) < 0))) add(2, 'Có số âm trong biểu đồ chồng, dễ đọc sai: dùng column hoặc bar');
  if (PIES.includes(id)) { if (body.length > 4) add(2, body.length + ' phần là nhiều với hình ' + k.name.toLowerCase() + ': dùng bar (xếp hạng) hoặc segment'); else add(3, 'Thanh ngang (bar) hoặc thanh tỷ trọng (segment) thường dễ so hơn hình tròn'); }
  if ([...PIES, 'segment'].includes(id) && body.length && body.every((r) => /%\s*$/.test(String(r[1])))) { const t = body.reduce((a, r) => a + (val(r, 1) || 0) * 100, 0); if (Math.abs(t - 100) > 1) add(1, 'Các tỷ lệ cộng lại là ' + (Math.round(t * 10) / 10).toLocaleString('vi-VN') + '%, không phải 100%'); }
  if (['line', 'area', 'areastack'].includes(id)) { if (cats.length > 1 && !times && !cats.some((c) => /\d/.test(c))) add(2, 'Cột đầu không phải thời gian; đường nối gợi ý sai về thứ tự: dùng bar'); if (series > 4) add(2, series + ' đường khó phân biệt: tách nhiều biểu đồ nhỏ hoặc giữ tối đa 4'); if (body.length === 2) add(3, 'Chỉ có hai mốc: dumbbell hoặc column rõ hơn'); }
  if (id === 'bar' && times) add(2, 'Số liệu theo thời gian: dùng line hoặc column để đọc từ trái sang phải'); if (['column', 'bar'].includes(id) && series > 3) add(2, series + ' chuỗi cạnh nhau khó so: tách biểu đồ hoặc dùng heatmap'); if (['stack', 'barstack', 'stack100', 'bar100'].includes(id) && series > 5) add(2, series + ' phần chồng nhau là nhiều: gộp phần nhỏ thành "Khác"');
  if (id === 'column' && !times && (body.length > 8 || cats.some((c) => c.length > 22))) add(3, 'Nhiều nhóm hoặc tên dài: bar dễ đọc hơn'); if (id === 'gauge' && body.length > 1) add(3, 'Nhiều chỉ tiêu: bullet gọn và dễ so hơn'); if (id === 'control' && body.length < 10) add(2, 'Mới có ' + body.length + ' lần đo, giới hạn kiểm soát chưa đáng tin'); if (id === 'kpi' && body.length > 5) add(3, body.length + ' chỉ số cùng cỡ: chọn 3 đến 5 chỉ số chính');
  if (id !== 'kpi') { if (!title) add(2, 'Chưa có tiêu đề'); else if (!SAYS.test(plain(title))) add(3, 'Tiêu đề "' + title + '" mới là tên chỉ tiêu; nên nói kết luận, có số'); }
  if (!['kpi', 'gauge', 'breakeven'].includes(id) && blank(o.unit) && !rows.flat().some((v) => /[%₫]|đồng|vnd/i.test(String(v)))) add(2, 'Chưa ghi đơn vị tính (unit)'); if (blank(o.note)) add(3, 'Chưa ghi nguồn và kỳ số liệu (note)');
  return out.sort((a, b) => a.level - b.level);
}
