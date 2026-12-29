/* The knowledge store: what was learnt from books about choosing and drawing charts. chart-guide.mjs asks it which chart to propose
   and what to look at in a finished one, so a rule added later changes both.
     pack  = {version, books: [{id, title, author?, note?, added?}], rules: [rule], off: [ids of books or rules switched off]}
     rule  = {id, book, ref?, topic, text, charts?, prefer?, avoid?, limit?, need?}
       charts: [type]                        the types the text is about
       prefer: {when: ["xu huong", "tu * den"], charts: [best, next]}   words of the question (accents do not matter, * = anything)
       avoid:  {charts, instead?}            proposed less, and pointed out when used
       limit:  {charts, what: rows|series, min?, max?}                  pointed out when a chart is outside of it
       need:   title | conclusion | unit | note                         pointed out when missing
   BUILTIN ships with the app; the owner's pack is a file next to the template library, shared by the app and the MCP server.
   The rules are written in our own words. No text of the books is kept here, and none belongs in this public repository. */
import { CHART } from './charts.mjs';

export const KB_TOPICS = { muc: 'Mục đích và người xem', chon: 'Chọn biểu đồ', don: 'Giảm nhiễu', mau: 'Màu và điểm nhấn', chu: 'Tiêu đề và chữ', bo: 'Bố cục', ke: 'Kể chuyện, trình bày', so: 'Số liệu trung thực' };
export const kbPlain = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const CKN = 'Cole Nussbaumer Knaflic', BARS = ['column', 'bar', 'stack', 'barstack'], PIES = ['pie', 'donut'];
const BOOKS = [{ id: 'swd1', title: 'Storytelling with Data', author: CKN }, { id: 'swd2', title: "Storytelling with Data: Let's Practice!", author: CKN }, { id: 'swd3', title: 'Storytelling with You', author: CKN }, { id: 'app', title: 'Quy tắc có sẵn của ứng dụng', note: 'Thông lệ chung, cho các loại biểu đồ mà ba quyển sách không bàn tới.' }];
const pf = (when, ...charts) => ({ prefer: { when: when.split('|'), charts } }), av = (charts, ...instead) => ({ avoid: { charts, instead } }), lm = (charts, what, o) => ({ limit: { charts, what, ...o } });
const RULES = [   // ids are made from the order inside a book: add new rules at the end of their book, never in between
  // ---- book 1
  ['swd1', 'ch. 1', 'muc', 'Trước khi vẽ, trả lời: ai xem, họ cần biết hoặc làm gì, số liệu nào chứng minh. Người xem là một nhóm cụ thể, không phải "mọi người".'],
  ['swd1', 'ch. 1', 'muc', 'Viết ý chính thành một câu trọn vẹn, có quan điểm và có điều được hoặc mất, rồi mới chọn số liệu.'],
  ['swd1', 'ch. 1', 'muc', 'Trang gửi người khác là để giải thích, không phải để bày hết những gì đã phân tích. Số không phục vụ ý chính thì bỏ hoặc đưa vào phụ lục.'],
  ['swd1', 'ch. 2', 'chon', 'Chỉ có một hai con số cần nhớ thì viết thẳng con số thật to, không cần biểu đồ.', pf('con so chinh|tong quan|chi so chinh|the chi so|mot con so', 'kpi')],
  ['swd1', 'ch. 2', 'chon', 'Diễn biến liên tục theo thời gian dùng đường.', pf('xu huong|dien bien|theo thang|theo quy|theo nam|theo tuan|theo ngay|theo thoi gian|qua cac thang|qua cac quy|qua cac nam|qua cac ky|tang truong|du bao', 'line', 'area')],
  ['swd1', 'ch. 2', 'chon', 'So sánh các nhóm dùng thanh ngang, nhất là khi tên dài; xếp theo giá trị để thấy ngay thứ hạng.', pf('so sanh|xep hang|cao nhat|thap nhat|top|nhieu nhat|it nhat|lon nhat|nho nhat|theo khach|theo nhom|theo chi nhanh|theo san pham|theo nhan vien|theo bo phan|theo khoan muc', 'bar', 'column')],
  ['swd1', 'ch. 2', 'chon', 'Hai mốc của nhiều nhóm: nối hai điểm của từng nhóm để thấy ngay mức thay đổi.', pf('truoc va sau|truoc sau|hai moc|hai thoi diem|hai ky|hai nam|cung ky|chenh lech', 'dumbbell', 'column')],
  ['swd1', 'ch. 2', 'chon', 'Đi từ số đầu tới số cuối qua các khoản tăng giảm dùng thác nước.', pf('tu * den|tu * toi|tu * ra |tang giam|giai thich bien dong|cau thanh loi nhuan|dau ky|cuoi ky', 'waterfall')],
  ['swd1', 'ch. 2', 'chon', 'Quan hệ giữa hai số đo dùng phân tán, thêm đường mức trung bình để có chỗ so.', pf('quan he giua|tuong quan|phu thuoc|anh huong giua', 'scatter', 'bubble')],
  ['swd1', 'ch. 2', 'chon', 'Bảng nhiều số cần dẫn mắt tới chỗ cao thấp: tô một màu đậm nhạt dần.', pf('hai chieu|mat do|ma tran|theo gio|theo thu', 'heatmap')],
  ['swd1', 'ch. 2', 'chon', 'Kết quả khảo sát theo mức đồng ý dùng thanh ngang chồng 100%, vì hai đầu thanh có gốc chung để so.', pf('khao sat|hai long|dong y|likert', 'bar100')],
  ['swd1', 'ch. 2', 'chon', 'Tránh hình tròn và vành khuyên: mắt so góc và diện tích kém hơn so độ dài.', { ...av(PIES, 'bar', 'segment'), charts: PIES }],
  ['swd1', 'ch. 2', 'chon', 'Cột và thanh luôn bắt đầu từ 0; cần phóng to khoảng dao động thì đổi sang đường và ghi rõ trục không từ 0.', { charts: [...BARS, 'line'] }],
  ['swd1', 'ch. 2', 'chon', 'Không đặt hai trục số khác nhau trên một hình; tách thành hai hình chung trục thời gian.', { charts: ['combo'] }],
  ['swd1', 'ch. 3', 'don', 'Bỏ thứ gì mà bỏ đi người đọc không mất thông tin: khung, lưới đậm, chú giải thừa, số lẻ vô nghĩa.'],
  ['swd1', 'ch. 4, 9', 'don', 'Quá nhiều đường trên một hình thì rối: giữ ít đường, hoặc tách thành nhiều hình nhỏ cùng trục.', lm(['line', 'areastack'], 'series', { max: 4 })],
  ['swd1', 'ch. 4', 'mau', 'Để mọi thứ màu xám, chỉ dùng một màu nhấn cho điều cần chú ý. Một màu giữ một ý nghĩa trên cả trang.'],
  ['swd1', 'ch. 4', 'mau', 'Không để đỏ và xanh lá tự nói lên tốt xấu; thêm dấu, chữ, hoặc dùng cam và xanh dương cho người mù màu.'],
  ['swd1', 'ch. 4', 'mau', 'Phép thử: nhìn lại sau khi rời mắt, mắt dừng ở đâu đầu tiên? Chỗ đó phải là ý chính.'],
  ['swd1', 'ch. 5', 'chu', 'Tiêu đề nói kết luận, không chỉ nêu tên chỉ tiêu.', { need: 'conclusion' }],
  ['swd1', 'ch. 5', 'chu', 'Biểu đồ nào cũng có tiêu đề.', { need: 'title' }],
  ['swd1', 'ch. 5', 'chu', 'Trục và con số phải có đơn vị.', { need: 'unit' }],
  ['swd1', 'ch. 8', 'chu', 'Cuối hình ghi nguồn, kỳ số liệu, định nghĩa chỉ tiêu khi cần.', { need: 'note' }],
  ['swd1', 'ch. 4, 5', 'bo', 'Căn trái, chừa khoảng trắng, đặt ý quan trọng nhất ở góc trên bên trái.'],
  ['swd1', 'ch. 7', 'ke', 'Chuỗi hình đi theo mạch: bối cảnh, điều bất thường, việc cần làm. Đọc riêng các tiêu đề phải thành một câu chuyện.'],
  ['swd1', 'ch. 1', 'so', 'Không chỉ chọn số liệu ủng hộ ý mình; nêu cả điều trái chiều.'],
  // ---- book 2
  ['swd2', 'ch. 7', 'chon', 'Mỗi biểu đồ trả lời một câu hỏi. Vừa muốn thấy tổng vừa muốn thấy cơ cấu thì tách làm hai hình.', { charts: ['stack', 'stack100'] }],
  ['swd2', 'ch. 7', 'chon', 'Cơ cấu của một tổng: thanh tỷ trọng hoặc thanh chồng 100%; đặt phần cần theo dõi sát mép để dễ so.', pf('co cau|ty trong|ty le|phan tram|chiem|thanh phan|gom nhung', 'segment', 'bar100', 'stack100')],
  ['swd2', 'ch. 2', 'chon', 'Hạn chế miền tô khi diện tích không có nghĩa, và khi các miền che nhau; đường rõ hơn.', { charts: ['area', 'areastack'] }],
  ['swd2', 'ch. 3', 'don', 'Chọn một: ghi số lên hình hoặc giữ trục số. Cần số chính xác thì ghi số, cần hình dạng thì giữ trục.'],
  ['swd2', 'ch. 7', 'don', 'Số thực tế vẽ nét liền; nét đứt chỉ dành cho mục tiêu hoặc dự báo, và phải có nhãn.'],
  ['swd2', 'ch. 7', 'chu', 'Dùng lời của nghiệp vụ, không dùng tên cột trong cơ sở dữ liệu; chữ viết tắt giải thích một lần.'],
  ['swd2', '', 'bo', 'Các hình cần so với nhau phải cùng thang số và cùng thứ tự nhóm.'],
  ['swd2', 'ch. 6', 'ke', 'Với mỗi hình, tự hỏi "vậy thì sao?". Không trả lời được bằng một câu thì bỏ hình đó.'],
  ['swd2', 'ch. 7', 'so', 'Trước khi báo động một chênh lệch, cho thấy quy mô: tỷ lệ cao trên lượng nhỏ có thể không đáng kể.'],
  ['swd2', 'ch. 9', 'so', 'Tổng phải đúng và khớp giữa thẻ chỉ số với biểu đồ; nhờ một người ngoài xem lại trước khi gửi.'],
  // ---- book 3
  ['swd3', 'ch. 1', 'muc', 'Chọn một người ra quyết định chính. Nhiều nhóm người xem thì làm nhiều trang.'],
  ['swd3', 'ch. 2', 'muc', 'Không nêu được hành động mong muốn thì cân nhắc có nên làm trang này không.'],
  ['swd3', 'ch. 3', 'ke', 'Phác thứ tự các hình trên giấy trước, bỏ bớt có chủ ý, rồi mới dựng.'],
  ['swd3', 'ch. 3', 'ke', 'Người xem đã tin và bận thì mở đầu bằng kết luận; người chưa đồng tình thì dẫn từ bằng chứng tới kết luận.'],
  ['swd3', 'ch. 6', 'chu', 'Tiêu đề gọn trong một dòng, nêu điều người xem cần nhớ. Mở đầu và kết thúc bằng cùng một ý.'],
  ['swd3', 'ch. 7', 'chon', 'Ưu tiên dạng quen thuộc. Dạng lạ chỉ dùng khi người xem đã biết cách đọc, và giải thích từng lớp.', { charts: ['radar', 'sankey', 'box', 'treemap'] }],
  ['swd3', 'ch. 7', 'mau', 'Mỗi hình nhấn nhiều nhất một hai chỗ. Nhấn nhiều nơi thì không còn chỗ nào nổi bật.'],
  ['swd3', 'phần trình bày', 'so', 'Nói rõ số nào đã xác minh, số nào là ước tính.'],
  ['swd3', 'phần trình bày', 'ke', 'Khi so sánh, đặt trước hoặc kế hoạch bên trái, sau hoặc thực tế bên phải.'],
  // ---- the app's own
  ['app', '', 'chon', 'Thực hiện so với kế hoạch của nhiều chỉ tiêu: thanh thực hiện kèm vạch kế hoạch.', pf('ke hoach|muc tieu|chi tieu|hoan thanh|ngan sach', 'bullet', 'dumbbell')],
  ['app', '', 'chon', 'Tìm ít nguyên nhân gây phần lớn vấn đề: Pareto.', pf('pareto|80/20|80 20|nguyen nhan chinh|nguyen nhan chu yeu|nguyen nhan nao|loi nao', 'pareto')],
  ['app', '', 'chon', 'Số còn lại qua từng bước nối tiếp: phễu.', pf('pheu|chuyen doi|roi rung|qua cac buoc|qua cac giai doan', 'funnel')],
  ['app', '', 'chon', 'Dòng tiền, dòng hàng từ nguồn tới đích: Sankey.', pf('dong tien|dong chay|dong hang|di dau|tu dau', 'sankey')],
  ['app', '', 'chon', 'Theo dõi một chỉ số có ổn định không: biểu đồ kiểm soát với giới hạn 3 sigma.', pf('kiem soat|on dinh|bat thuong|spc|vuot gioi han', 'control', 'line')],
  ['app', '', 'chon', 'Biểu đồ kiểm soát cần ít nhất 10 lần đo để giới hạn đáng tin.', lm(['control'], 'rows', { min: 10 })],
  ['app', '', 'chon', 'Một số đo phân bố ra sao: phân phối, hoặc hộp và râu khi so nhiều nhóm.', pf('phan bo|phan phoi|tan suat|bao nhieu lan', 'histogram', 'box')],
  ['app', '', 'chon', 'Tìm sản lượng hòa vốn: đường doanh thu cắt đường chi phí.', pf('hoa von|break even|break-even', 'breakeven')],
  ['app', '', 'chon', 'Hồ sơ nhiều tiêu chí cùng thang điểm: mạng nhện, tối đa hai chuỗi.', { ...pf('nang luc|ky nang|danh gia nhieu mat', 'radar'), ...lm(['radar'], 'series', { max: 2 }) }],
  ['app', '', 'chon', 'Giá theo phiên giao dịch: nến.', pf('co phieu|chung khoan|gia mo cua', 'candle')],
  ['app', '', 'chon', 'Nếu vẫn dùng hình tròn, giữ tối đa 4 phần.', lm(PIES, 'rows', { max: 4 })],
  ['app', '', 'chon', 'Kiểu đồng hồ tốn chỗ và khó so nhiều chỉ tiêu.', av(['gauge'], 'bullet')],
  ['app', '', 'chon', 'Cột chồng quá nhiều phần thì phần giữa không so được: gộp phần nhỏ thành "Khác".', lm(['stack', 'barstack', 'stack100', 'bar100'], 'series', { max: 5 })],
  ['app', '', 'chon', 'Nhiều cột sát nhau trong một nhóm rất khó so: bớt chuỗi hoặc đổi sang bảng tô màu.', { ...lm(['column', 'bar'], 'series', { max: 3 }) }],
  ['app', '', 'bo', 'Một dải thẻ chỉ số nên có 3 đến 5 thẻ.', lm(['kpi'], 'rows', { max: 5 })],
];
const seen = {};
export const BUILTIN = { version: 1, books: BOOKS, rules: RULES.map(([book, ref, topic, text, more]) => ({ id: book + '-' + (seen[book] = (seen[book] || 0) + 1), book, ...(ref ? { ref } : {}), topic, text, ...more })), off: [] };

export const kbEmpty = () => ({ version: 1, books: [], rules: [], off: [] });
export function kbRead(text) {   // the owner's file; anything that cannot be used is left out, never thrown at the reader
  let j; try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch { return kbEmpty(); } const p = kbEmpty(), own = (id) => typeof id === 'string' && id && !BUILTIN.books.some((b) => b.id === id); if (!j || typeof j !== 'object') return p;
  for (const b of Array.isArray(j.books) ? j.books : []) if (b && own(b.id) && b.title && !p.books.some((q) => q.id === b.id)) p.books.push({ ...b, title: String(b.title) });
  for (const r of Array.isArray(j.rules) ? j.rules : []) if (r && r.id && p.books.some((b) => b.id === r.book) && !p.rules.some((q) => q.id === r.id)) try { p.rules.push({ ...kbRule(r), id: String(r.id), book: r.book }); } catch { /* not usable */ }
  p.off = [...new Set((Array.isArray(j.off) ? j.off : []).filter((x) => typeof x === 'string'))]; return p;
}
const strings = (v, what) => { const l = (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((x) => String(x ?? '').trim()).filter(Boolean); if (!l.length) throw new Error(what + ' đang trống'); return l; };
const types = (v, what) => strings(v, what).map((t) => { if (!CHART[t]) throw new Error(`${what}: không có loại biểu đồ "${t}". Các loại: ${Object.keys(CHART).join(', ')}`); return t; });
export function kbRule(r) {   // checked and tidied; throws with the reason
  const text = String(r.text ?? '').replace(/\s+/g, ' ').trim(), out = { topic: r.topic || 'chon', text }; if (text.length < 10) throw new Error('quy tắc cần text rõ nghĩa'); if (text.length > 400) throw new Error('text dài quá 400 ký tự: viết gọn bằng lời của mình, không chép nguyên đoạn sách');
  if (!KB_TOPICS[out.topic]) throw new Error(`topic phải là ${Object.keys(KB_TOPICS).join(', ')}`); if (r.ref) out.ref = String(r.ref).slice(0, 60); if (r.charts) out.charts = types(r.charts, 'charts');
  if (r.prefer) { out.prefer = { when: strings(r.prefer.when, 'prefer.when').map(kbPlain), charts: types(r.prefer.charts, 'prefer.charts') }; if (out.prefer.when.some((w) => w.replace(/\*/g, '').trim().length < 3)) throw new Error('prefer.when: từ khóa quá ngắn'); }
  if (r.avoid) out.avoid = { charts: types(r.avoid.charts, 'avoid.charts'), ...(r.avoid.instead?.length ? { instead: types(r.avoid.instead, 'avoid.instead') } : {}) };
  if (r.limit) { const l = r.limit, n = (v) => v === undefined || (Number.isFinite(v) && v > 0); if (!['rows', 'series'].includes(l.what) || !n(l.min) || !n(l.max) || (l.min === undefined && l.max === undefined)) throw new Error('limit cần what (rows hoặc series) và min hoặc max'); out.limit = { charts: types(l.charts, 'limit.charts'), what: l.what, ...(l.min !== undefined ? { min: l.min } : {}), ...(l.max !== undefined ? { max: l.max } : {}) }; }
  if (r.need) { if (!['title', 'conclusion', 'unit', 'note'].includes(r.need)) throw new Error('need phải là title, conclusion, unit hoặc note'); out.need = r.need; } return out;
}
export const kbBooks = (own) => [...(own?.books || []), ...BUILTIN.books], kbOff = (own, id) => !!own?.off?.includes(id);
export const kbAll = (own) => [...(own?.rules || []), ...BUILTIN.rules];   // the owner's first: they are newer and win a tie
export const kbActive = (own) => kbAll(own).filter((r) => !kbOff(own, r.id) && !kbOff(own, r.book));
export const kbFrom = (own, r) => { const b = kbBooks(own).find((q) => q.id === r.book); return (b?.title || r.book) + (r.ref ? ', ' + r.ref : ''); };
export const kbTypes = (r) => [...new Set([...(r.charts || []), ...(r.prefer?.charts || []), ...(r.avoid?.charts || []), ...(r.limit?.charts || [])])];
export function kbFind(own, q = {}) { const w = kbPlain(q.query).split(' ').filter(Boolean); return kbAll(own).filter((r) => (!q.book || r.book === q.book) && (!q.topic || r.topic === q.topic) && (!q.chart || kbTypes(r).includes(q.chart)) && w.every((x) => (kbPlain(r.text) + ' ' + kbTypes(r).map((t) => t + ' ' + kbPlain(CHART[t]?.name)).join(' ') + ' ' + (r.prefer?.when.join(' ') || '')).includes(x))); }
const hits = new Map();
export function kbHit(rule, goal) {   // is the question about this rule? words of the question, whole words from the left
  const g = ' ' + kbPlain(goal).replace(/[?.,;:!()"]/g, ' ').replace(/\s+/g, ' ') + ' '; return rule.prefer.when.some((w) => { let re = hits.get(w); if (!re) hits.set(w, re = new RegExp('[ /-]' + w.trim().split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+') + '[ /-]')); return re.test(g); });
}
const words = (t) => new Set(kbPlain(t).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((x) => x.length > 1)), alike = (a, b) => { const A = words(a), B = words(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };
export const kbClash = (own, r) => kbActive(own).filter((q) => q.id !== r.id && ((r.prefer && q.avoid && r.prefer.charts[0] && q.avoid.charts.includes(r.prefer.charts[0])) || (r.avoid && q.prefer && r.avoid.charts.includes(q.prefer.charts[0])) || (r.limit && q.limit && r.limit.what === q.limit.what && r.limit.max !== undefined && q.limit.max !== undefined && r.limit.max !== q.limit.max && r.limit.charts.some((c) => q.limit.charts.includes(c)))));
export function kbLearn(own, book, rules) {   // adds a book, or more rules to one that is there → {book, added, twice, clash}; own is changed only when every rule is usable
  const title = String(book?.title ?? '').trim(); if (!title) throw new Error('Cần tên sách (book.title)'); if (!Array.isArray(rules) || !rules.length) throw new Error('Cần rules');
  const ok = rules.map((r, i) => { try { return kbRule(r || {}); } catch (e) { throw new Error(`rules[${i}]: ${e.message}`); } });
  if (BUILTIN.books.some((b) => kbPlain(b.title) === kbPlain(title))) throw new Error('"' + title + '" đã có sẵn trong ứng dụng. Muốn thêm quy tắc riêng thì đặt tên khác, ví dụ "' + title + ' (bổ sung)"');
  let b = own.books.find((q) => kbPlain(q.title) === kbPlain(title)); if (!b) { let id = 'b-' + (kbPlain(title).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'sach'), n = 2; const base = id; while (own.books.some((q) => q.id === id)) id = base + '-' + n++; b = { id, title }; own.books.push(b); }
  for (const k of ['author', 'note', 'added']) if (book[k]) b[k] = String(book[k]).slice(0, 300);
  const added = [], twice = [], clash = []; let n = Math.max(0, ...own.rules.filter((r) => r.book === b.id).map((r) => +r.id.split('.').pop() || 0));
  for (const r of ok) { const old = kbAll(own).find((q) => (q.book === b.id && alike(q.text, r.text) > .85) || kbPlain(q.text) === kbPlain(r.text)); if (old) { twice.push({ rule: r, old }); continue; } const z = { id: b.id + '.' + ++n, book: b.id, ...r }; own.rules.push(z); added.push(z); for (const q of kbClash(own, z)) clash.push({ rule: z, old: q }); }
  own.off = own.off.filter((x) => x !== b.id); return { book: b, added, twice, clash };
}
export function kbForget(own, id) {   // a book with its rules, or one rule; the built-in ones can only be switched off
  if (own.books.some((b) => b.id === id)) { const n = own.rules.filter((r) => r.book === id).length; own.books = own.books.filter((b) => b.id !== id); own.rules = own.rules.filter((r) => r.book !== id); own.off = own.off.filter((x) => x !== id && !x.startsWith(id + '.')); return n; }
  if (own.rules.some((r) => r.id === id)) { own.rules = own.rules.filter((r) => r.id !== id); own.off = own.off.filter((x) => x !== id); return 1; } if (kbAll(own).some((r) => r.id === id) || BUILTIN.books.some((b) => b.id === id)) throw new Error('Phần có sẵn không xóa được, chỉ tắt được'); throw new Error('Không có sách hoặc quy tắc "' + id + '"');
}
export function kbSwitch(own, id, on) { if (!kbBooks(own).some((b) => b.id === id) && !kbAll(own).some((r) => r.id === id)) throw new Error('Không có sách hoặc quy tắc "' + id + '"'); own.off = own.off.filter((x) => x !== id); if (!on) own.off.push(id); }
export const kbHow = (r) => [r.prefer && 'chọn', r.avoid && 'tránh', (r.limit || r.need) && 'soát'].filter(Boolean);
