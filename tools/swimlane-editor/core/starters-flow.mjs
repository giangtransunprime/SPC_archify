// Starter documents of the flow tab (FLOWS: vertical swimlane procedures) and of the table tab (ERDS: database tables).
import { erd, flow } from './starters-kit.mjs';

const LEGEND = { backend: 'Bước thực hiện', security: 'Quyết định, kiểm soát', database: 'Ghi sổ, lưu hồ sơ', external: 'Bên ngoài thực hiện' };
const WAYS = { down: { route: 'down-first' }, left: { fromSide: 'left', toSide: 'left' } };
const TIME = { columns: [['Thời gian', 110], ['Biểu mẫu', 140]], sub: 'Thời gian tính theo ngày làm việc, sửa theo quy định nội bộ của đơn vị' };
const POST = { type: 'database' }, OUT = { type: 'external' }, CHECK = { type: 'security' };

/* flow() plus the way chosen arrows take, { '5>6': 'down' }: without it two branches of one decision can lie on the same line. */
function proc(title, lanes, rows, edges, ways, o) {
  const d = flow(title, lanes, rows, edges, o);
  d.meta.legend = { entries: Object.fromEntries(Object.entries(LEGEND).map(([kind, label]) => [kind, { label }])) };
  for (const [key, way] of Object.entries(ways)) { const [from, to] = key.split('>'); Object.assign(d.edges.find((e) => e.from === 's' + from && e.to === 's' + to), WAYS[way]); }
  return d;
}

export const FLOWS = {
  'duyet-chi': proc('Phê duyệt đề nghị thanh toán', ['Người đề nghị', 'Trưởng bộ phận', 'Kế toán thanh toán', 'Kế toán trưởng', 'Giám đốc'], [
    [0, '(1. Lập giấy đề nghị', 'Ghi nội dung chi, số tiền, bên nhận tiền và ngày cần thanh toán. Đính kèm hợp đồng, hóa đơn, biên bản nghiệm thu.', ['Trong ngày', 'Giấy đề nghị thanh toán']],
    [1, '?2. Xác nhận', 'Trưởng bộ phận đối chiếu với kế hoạch chi của tháng và công việc đã hoàn thành, ký xác nhận trên giấy đề nghị.', ['4 giờ', 'Kế hoạch chi của bộ phận']],
    [2, '?3. Hồ sơ hợp lệ?', 'Đối chiếu tên đơn vị, mã số thuế, số tiền trên hóa đơn với hợp đồng. Tra sổ chi tiết 331 để không chi trùng.', ['1 ngày', 'Phiếu kiểm tra chứng từ']],
    [3, '4. Cân đối nguồn tiền', 'So số tiền đề nghị với số dư quỹ, số dư ngân hàng và lịch chi trong tuần. Kế toán trưởng ký soát xét.', ['4 giờ', 'Lịch chi tuần']],
    [4, '?5. Ký duyệt', 'Giám đốc ký giấy đề nghị. Khoản chi ngoài kế hoạch phải ghi rõ lý do duyệt.', ['1 ngày', 'Đề nghị đã duyệt']],
    [2, '6. Lập lệnh chi', 'Lập ủy nhiệm chi hoặc phiếu chi đúng số tiền, đúng bên nhận tiền đã duyệt, trình kế toán trưởng và giám đốc ký.', ['Trong ngày', 'Ủy nhiệm chi, phiếu chi']],
    [2, '(7. Ghi sổ, lưu hồ sơ', 'Ghi giảm 331 hoặc ghi chi phí, đánh dấu hóa đơn đã thanh toán, lưu theo số chứng từ chi.', ['Trong ngày', 'Phiếu kế toán'], POST],
  ], '1>2, 2>3:Đúng, 2>1:Trả lại!dashed, 3>4:Hợp lệ, 3>1:Bổ sung!dashed, 4>5, 5>6:Duyệt, 5>1:Không duyệt!dashed, 6>7', { '5>6': 'down', '5>1': 'left' }, { ...TIME, layout: { laneWidth: 166, descriptionWidth: 340 } }),

  'mua-hang': proc('Quy trình mua hàng', ['Bộ phận đề nghị', 'Giám đốc', 'Phòng mua hàng', 'Kho', 'Kế toán'], [
    [0, '(1. Đề nghị mua hàng', 'Ghi tên hàng, quy cách, số lượng, ngày cần và mục đích sử dụng. Trưởng bộ phận ký xác nhận.', ['Trong ngày', 'Đề nghị mua hàng']],
    [2, '2. So sánh giá', 'Gửi yêu cầu báo giá tới các nhà cung cấp trong danh sách, lập bảng so sánh giá, ngày giao, điều kiện thanh toán.', ['3 ngày', 'Bảng so sánh giá']],
    [1, '?3. Ký duyệt', 'Giám đốc xem bảng so sánh, đối chiếu ngân sách và ký chọn nhà cung cấp.', ['1 ngày', 'Tờ trình mua hàng']],
    [2, '4. Đặt hàng', 'Lập đơn đặt hàng theo báo giá đã duyệt. Gửi bản sao cho kho và kế toán.', ['1 ngày', 'Đơn đặt hàng']],
    [3, '?5. Hàng đạt?', 'Thủ kho đếm số lượng, kiểm tra quy cách theo đơn đặt hàng, cùng người giao ký biên bản. Không đạt thì phòng mua hàng yêu cầu nhà cung cấp đổi, trả.', ['Khi hàng về', 'Biên bản kiểm nghiệm hàng hóa']],
    [3, '6. Nhập kho', 'Lập phiếu nhập kho theo số thực nhận, ghi thẻ kho, chuyển 1 liên cho kế toán.', ['Trong ngày', 'Phiếu nhập kho']],
    [4, '?7. Hóa đơn khớp?', 'So hóa đơn với đơn đặt hàng, phiếu nhập kho về số lượng, đơn giá, tiền thuế. Lệch thì phòng mua hàng làm việc với nhà cung cấp.', ['1 ngày', 'Bảng đối chiếu hóa đơn']],
    [4, '8. Ghi công nợ', 'Ghi Nợ 152, 156, 133 và Có 331 theo hóa đơn, phiếu nhập kho. Nhập hạn thanh toán vào sổ chi tiết.', ['Trong ngày', 'Sổ chi tiết 331'], POST],
    [4, '(9. Thanh toán', 'Lập đề nghị thanh toán khi đến hạn, trình giám đốc duyệt, chi tiền và ghi giảm 331.', ['Theo hợp đồng', 'Ủy nhiệm chi']],
  ], '1>2, 2>3, 3>4:Duyệt, 3>1:Không duyệt!dashed, 4>5, 5>6:Đạt, 5>4:Không đạt!dashed, 6>7, 7>8:Khớp, 7>4:Lệch!dashed, 8>9', { '7>4': 'left' }, { ...TIME, layout: { laneWidth: 166, descriptionWidth: 340 } }),

  'ban-hang': proc('Quy trình bán hàng và thu tiền', ['Khách hàng', 'Phòng kinh doanh', 'Kế toán', 'Kho, giao nhận'], [
    [0, '(1. Yêu cầu báo giá', 'Khách hàng gửi danh mục hàng, số lượng, nơi giao và ngày cần hàng.', ['Khi phát sinh', 'Yêu cầu báo giá'], OUT],
    [1, '2. Lập báo giá', 'Lập theo bảng giá đang áp dụng và lượng hàng còn trong kho. Trưởng phòng ký trước khi gửi.', ['1 ngày', 'Báo giá']],
    [0, '?3. Đồng ý giá?', 'Khách hàng ký đơn đặt hàng, hợp đồng hoặc đề nghị sửa giá, số lượng, ngày giao. Không mua thì phòng kinh doanh đóng yêu cầu.', ['Trong hạn của báo giá', 'Đơn đặt hàng'], OUT],
    [1, '4. Nhập đơn', 'Nhập đơn vào phần mềm đúng giá, điều kiện đã ký. Chuyển kế toán kiểm tra hạn mức nợ.', ['Trong ngày', 'Đơn bán hàng']],
    [2, '?5. Trong hạn mức nợ?', 'Cộng giá trị đơn với số dư 131 và so với hạn mức nợ của khách hàng. Vượt hạn mức thì phòng kinh doanh thu trước một phần.', ['4 giờ', 'Sổ chi tiết 131']],
    [3, '6. Xuất kho, giao hàng', 'Soạn hàng theo phiếu xuất kho. Khách hàng kiểm đếm rồi ký phiếu giao hàng.', ['Theo lịch giao hàng', 'Phiếu xuất kho, phiếu giao hàng']],
    [2, '7. Lập hóa đơn', 'Lập hóa đơn theo phiếu giao hàng đã ký. Ghi Nợ 131, Có 511, 3331 và Nợ 632, Có 156.', ['Trong ngày giao hàng', 'Hóa đơn điện tử'], POST],
    [0, '8. Thanh toán', 'Khách hàng chuyển khoản theo hạn trong hợp đồng, nội dung chuyển khoản ghi số hóa đơn.', ['Theo hợp đồng', 'Ủy nhiệm chi'], OUT],
    [2, '(9. Ghi thu, đối chiếu', 'Đối chiếu sao kê ngân hàng với từng hóa đơn, ghi giảm 131. Hằng tháng gửi khách hàng biên bản đối chiếu công nợ.', ['Trong ngày', 'Biên bản đối chiếu công nợ'], POST],
  ], '1>2, 2>3, 3>4:Đồng ý, 3>2:Cần sửa!dashed, 4>5, 5>6:Đạt, 5>4:Vượt!dashed, 6>7, 7>8, 8>9', { '3>4': 'down' }, { ...TIME, layout: { laneWidth: 166 } }),

  'tiep-nhan': proc('Tiếp nhận và xử lý hồ sơ khách hàng', ['Khách hàng', 'Bộ phận tiếp nhận', 'Chuyên viên', 'Trưởng nhóm'], [
    [0, '(1. Yêu cầu dịch vụ', 'Khách hàng nêu dịch vụ cần làm, thời hạn mong muốn và gửi tài liệu hiện có.', ['Khi phát sinh', 'Phiếu yêu cầu dịch vụ'], OUT],
    [1, '2. Tiếp nhận, báo phí', 'Ghi sổ theo dõi, kiểm tra thông tin khách hàng, gửi báo giá và danh mục hồ sơ phải nộp.', ['Trong ngày', 'Báo giá, danh mục hồ sơ']],
    [0, '3. Giao hồ sơ', 'Khách hàng ký hợp đồng dịch vụ và giao tài liệu theo danh mục.', ['Theo lịch hẹn', 'Hợp đồng dịch vụ'], OUT],
    [1, '?4. Hồ sơ đầy đủ?', 'Đối chiếu từng tài liệu với danh mục, hai bên ký biên bản giao nhận. Tài liệu thiếu được ghi tên và ngày bổ sung.', ['4 giờ', 'Biên bản giao nhận hồ sơ']],
    [2, '5. Xử lý hồ sơ', 'Lập bảng tính, tờ khai hoặc báo cáo theo phạm vi hợp đồng. Ghi vướng mắc vào phiếu theo dõi công việc.', ['3 ngày', 'Phiếu theo dõi công việc']],
    [3, '?6. Soát xét', 'Đối chiếu số liệu với chứng từ gốc và phạm vi hợp đồng, trưởng nhóm ký phiếu soát xét.', ['1 ngày', 'Phiếu soát xét']],
    [1, '7. Bàn giao', 'Giao kết quả kèm tài liệu gốc, trình bày số liệu chính và những điểm khách hàng phải quyết định.', ['1 ngày', 'Biên bản bàn giao']],
    [0, '?8. Đồng ý kết quả?', 'Khách hàng kiểm tra kết quả, ký phiếu nghiệm thu hoặc ghi rõ điểm cần sửa.', ['3 ngày', 'Phiếu nghiệm thu'], OUT],
    [1, '(9. Thu phí, lưu hồ sơ', 'Lập hóa đơn phí dịch vụ, theo dõi thu tiền, lưu hồ sơ theo mã khách hàng và năm.', ['Trong ngày', 'Hóa đơn, phiếu lưu hồ sơ'], POST],
  ], '1>2, 2>3, 3>4, 4>5:Đủ, 4>3:Thiếu!dashed, 5>6, 6>7:Đạt, 6>5:Sửa lại!dashed, 7>8, 8>9:Đồng ý, 8>5:Cần sửa!dashed', { '6>7': 'down', '8>5': 'left' }, { ...TIME, layout: { laneWidth: 170 } }),

  'chung-tu': proc('Luân chuyển chứng từ kế toán', ['Phòng kinh doanh', 'Kho', 'Kế toán viên', 'Kế toán trưởng', 'Thủ quỹ'], [
    [0, '(1. Lập lệnh xuất hàng', 'Lập theo đơn đặt hàng khách hàng đã ký, trưởng phòng kinh doanh ký duyệt.', ['Lệnh xuất hàng', '2 liên: 1 lưu nơi lập, 1 chuyển kế toán']],
    [2, '2. Lập phiếu xuất kho', 'Đối chiếu lệnh xuất hàng với tồn kho trên sổ, lập phiếu xuất kho có số thứ tự liên tục.', ['Phiếu xuất kho', '3 liên: 1 lưu nơi lập, 1 cho kho, 1 cho người nhận hàng']],
    [1, '3. Xuất hàng, ký nhận', 'Giao đúng số lượng trên phiếu, người nhận ký. Thủ kho ghi thẻ kho, chuyển phiếu cho kế toán trong ngày.', ['Phiếu xuất kho đã ký nhận', '1 liên của kho chuyển lại kế toán']],
    [2, '4. Lập hóa đơn', 'Lập bản nháp theo phiếu xuất kho đã đủ chữ ký. Kiểm tra tên khách hàng, số lượng, đơn giá, tiền thuế.', ['Hóa đơn điện tử, bản nháp', '1 bản nháp trên phần mềm hóa đơn']],
    [3, '?5. Duyệt hóa đơn', 'Kế toán trưởng so bản nháp với lệnh xuất hàng, phiếu xuất kho. Đúng thì duyệt phát hành, sai thì trả lại kèm ghi chú.', ['Hóa đơn điện tử đã phát hành', 'Bản điện tử gửi khách hàng, lưu trên phần mềm']],
    [2, '6. Ghi sổ', 'Ghi Nợ 131, Có 511, 3331 và Nợ 632, Có 156. Ghi số bút toán lên chứng từ.', ['Phiếu kế toán', '1 liên, kẹp cùng bộ chứng từ'], POST],
    [4, '7. Thu tiền', 'Kế toán viên lập phiếu thu, ghi Nợ 111, Có 131. Thủ quỹ đếm tiền, ký phiếu thu, ghi sổ quỹ, cuối ngày đối chiếu tồn quỹ với sổ 111.', ['Phiếu thu', '3 liên: 1 lưu nơi lập, 1 cho thủ quỹ, 1 cho người nộp tiền']],
    [2, '(8. Lưu trữ chứng từ', 'Xếp theo số chứng từ trong tháng, đóng tập, ghi bìa, ký biên bản giao kho lưu trữ.', ['Tập chứng từ tháng', '1 tập, lưu tại kho hồ sơ kế toán'], POST],
  ], '1>2, 2>3, 3>4, 4>5, 5>6:Duyệt, 5>4:Trả lại!dashed, 6>7, 7>8', { '5>6': 'down', '6>7': 'down', '7>8': 'down' }, { columns: [['Chứng từ', 140], ['Số liên', 180]], layout: { laneWidth: 156, descriptionWidth: 320 }, sub: 'Ví dụ bộ chứng từ bán hàng, thu tiền mặt' }),

  'kiem-soat': proc('Quy trình thanh toán có điểm rủi ro và kiểm soát', ['Bộ phận đề nghị', 'Kế toán thanh toán', 'Kế toán trưởng', 'Giám đốc'], [
    [0, '(1. Lập giấy đề nghị', 'Nêu nội dung chi, số tiền, bên nhận tiền, kèm hợp đồng và hóa đơn.', ['Chi cho công việc không có thật hoặc ngoài kế hoạch.', 'Trưởng bộ phận ký xác nhận công việc đã xong và có trong kế hoạch chi.']],
    [1, '?2. Hồ sơ hợp lệ?', 'Đối chiếu hóa đơn với hợp đồng, đơn đặt hàng và biên bản nghiệm thu.', ['Hóa đơn sai thông tin hoặc đã được thanh toán.', 'Phần mềm cảnh báo hóa đơn trùng số hoặc đã chi.']],
    [2, '3. Soát xét công nợ', 'So số tiền đề nghị với số dư 331 và khoản ứng trước chưa trừ.', ['Trả quá số còn nợ, không trừ tiền ứng trước.', 'Mỗi quý đối chiếu công nợ, có chữ ký của nhà cung cấp.'], CHECK],
    [3, '?4. Ký duyệt', 'Giám đốc ký duyệt theo thẩm quyền ghi trong quy chế tài chính.', ['Chia nhỏ khoản chi để tránh mức trình duyệt.', 'Phần mềm cộng dồn các đề nghị của cùng một hợp đồng.']],
    [1, '5. Lập lệnh chi', 'Nhập lệnh chuyển tiền trên ngân hàng điện tử theo đề nghị đã duyệt.', ['Sai số tài khoản hoặc sai tên bên nhận tiền.', 'Chọn từ danh mục đã khóa, thay đổi phải có văn bản.']],
    [3, '6. Ký lệnh chi', 'Chủ tài khoản so lệnh chuyển tiền với đề nghị đã duyệt rồi ký số.', ['Một người vừa lập lệnh vừa duyệt lệnh.', 'Tách quyền lập và duyệt, mỗi người một thiết bị ký số.'], CHECK],
    [1, '7. Ghi sổ', 'Ghi giảm 331 theo giấy báo của ngân hàng trong ngày chi tiền.', ['Ghi sai nhà cung cấp hoặc sai kỳ.', 'Phần mềm buộc chọn hóa đơn, chặn ghi vào kỳ đã khóa.'], POST],
    [2, '(8. Đối chiếu ngân hàng', 'Khớp sao kê ngân hàng với sổ kế toán, giải trình từng khoản lệch.', ['Khoản đã chi nhưng không ghi sổ.', 'Người đối chiếu không lập lệnh, không duyệt lệnh chi.'], CHECK],
  ], '1>2, 2>3:Hợp lệ, 2>1:Bổ sung!dashed, 3>4, 4>5:Duyệt, 4>1:Không duyệt!dashed, 5>6, 6>7, 7>8', { '4>5': 'down', '4>1': 'left', '5>6': 'down', '6>7': 'down', '7>8': 'down' }, { columns: [['Rủi ro', 200], ['Kiểm soát', 210]], layout: { laneWidth: 166, descriptionWidth: 330 }, sub: 'Mỗi bước nêu một rủi ro chính và thủ tục kiểm soát tương ứng' }),

  'to-khai': proc('Lập và nộp tờ khai thuế', ['Kế toán viên', 'Kế toán thuế', 'Kế toán trưởng', 'Giám đốc', 'Cơ quan thuế'], [
    [0, '(1. Thu thập hóa đơn', 'Tải hóa đơn đầu vào, đầu ra trong kỳ từ hệ thống hóa đơn điện tử, xếp theo ngày và theo đối tác.'],
    [1, '?2. Số liệu khớp?', 'Đối chiếu bảng kê hóa đơn với sổ chi tiết 133, 3331, 511. Hóa đơn thiếu hoặc sai thông tin được trả lại kế toán viên kèm danh sách.'],
    [1, '3. Lập tờ khai', 'Nhập tờ khai trên phần mềm kê khai, kiểm tra số thuế còn được khấu trừ chuyển từ kỳ trước, kết xuất tệp và bản in để soát xét.'],
    [2, '?4. Soát xét', 'So doanh thu, thuế đầu vào, thuế đầu ra với sổ cái và với kỳ trước. Kế toán trưởng ký nháy bản in tờ khai.'],
    [3, '5. Ký số tờ khai', 'Giám đốc xem bảng tóm tắt số thuế phải nộp hoặc còn được khấu trừ, ký số trên tệp tờ khai.'],
    [1, '6. Nộp tờ khai', 'Gửi tệp đã ký số qua cổng giao dịch điện tử của cơ quan thuế, lưu mã giao dịch và giờ nộp.'],
    [4, '?7. Được tiếp nhận?', 'Cơ quan thuế trả thông báo chấp nhận, hoặc không chấp nhận kèm lý do, qua cổng giao dịch điện tử.', [], OUT],
    [1, '8. Nộp thuế', 'Nếu có số thuế phải nộp, lập giấy nộp tiền theo tờ khai, ghi Nợ 3331 và đối chiếu số dư sau khi nộp.', [], POST],
    [0, '(9. Lưu hồ sơ', 'Lưu tờ khai, thông báo chấp nhận, giấy nộp tiền và bảng kê hóa đơn theo loại thuế, kỳ kê khai.', [], POST],
  ], '1>2, 2>3:Khớp, 2>1:Lệch!dashed, 3>4, 4>5:Đạt, 4>3:Sửa lại!dashed, 5>6, 6>7, 7>8:Chấp nhận, 7>3:Không chấp nhận!dashed, 8>9', { '7>8': 'down', '7>3': 'left' }, { layout: { laneWidth: 172, descriptionWidth: 460 }, sub: 'Ví dụ tờ khai thuế giá trị gia tăng, sửa lại khi dùng cho loại thuế khác' }),

  luong: proc('Tính và trả lương', ['Các bộ phận', 'Phòng nhân sự', 'Kế toán lương', 'Kế toán trưởng', 'Giám đốc'], [
    [0, '(1. Chốt công', 'Trưởng bộ phận ký bảng chấm công, kèm phiếu làm thêm giờ, đơn nghỉ đã duyệt.', ['Ngày làm việc thứ 1', 'Bảng chấm công']],
    [1, '?2. Công khớp?', 'Đối chiếu bảng chấm công với dữ liệu máy chấm công, đơn nghỉ và danh sách lao động.', ['Ngày làm việc thứ 2', 'Bảng tổng hợp ngày công']],
    [2, '3. Tính lương', 'Tính lương theo công, làm thêm, phụ cấp. Trừ bảo hiểm, thuế thu nhập cá nhân, tạm ứng.', ['Ngày làm việc thứ 3', 'Bảng thanh toán lương']],
    [3, '?4. Soát xét', 'So quỹ lương với tháng trước, tính lại lương của một số người ở mỗi bộ phận. Kế toán trưởng ký bảng lương.', ['Ngày làm việc thứ 4', 'Phiếu soát xét']],
    [4, '?5. Ký duyệt', 'Giám đốc so tổng quỹ lương với kế hoạch, ký bảng thanh toán lương và danh sách chi trả.', ['Ngày làm việc thứ 4', 'Danh sách chi trả']],
    [2, '6. Chi lương', 'Chuyển khoản theo danh sách đã duyệt, gửi phiếu lương riêng cho từng người.', ['Ngày làm việc thứ 5', 'Ủy nhiệm chi, phiếu lương']],
    [2, '(7. Ghi sổ, lưu hồ sơ', 'Ghi Nợ 622, 627, 641, 642, Có 334, 338, ghi giảm 334 theo số đã chi. Lưu hồ sơ lương theo tháng.', ['Ngày làm việc thứ 5', 'Phiếu kế toán'], POST],
  ], '1>2, 2>3:Khớp, 2>1:Lệch!dashed, 3>4, 4>5:Đạt, 4>3:Sửa lại!dashed, 5>6:Duyệt, 5>3:Trả lại!dashed, 6>7', { '5>6': 'down', '5>3': 'left' }, { ...TIME, layout: { laneWidth: 166, descriptionWidth: 340 }, sub: 'Ngày tính từ đầu tháng sau, sửa theo lịch trả lương của đơn vị' }),

  'tuyen-dung': proc('Tuyển dụng nhân sự', ['Giám đốc', 'Bộ phận đề nghị', 'Phòng nhân sự', 'Ứng viên'], [
    [1, '(1. Đề nghị tuyển dụng', 'Nêu vị trí, số lượng, mô tả công việc, mức lương dự kiến và ngày cần người. Trưởng bộ phận ký.'],
    [0, '?2. Phê duyệt', 'Giám đốc đối chiếu với định biên và quỹ lương năm, ký phiếu đề nghị tuyển dụng.'],
    [2, '3. Thông báo tuyển dụng', 'Đăng tin theo mô tả công việc đã duyệt, ghi hạn nhận hồ sơ và người liên hệ.'],
    [3, '4. Nộp hồ sơ', 'Ứng viên gửi đơn ứng tuyển, sơ yếu lý lịch, văn bằng và giấy tờ chứng minh kinh nghiệm.', [], OUT],
    [2, '5. Sơ tuyển', 'So hồ sơ với yêu cầu bắt buộc của vị trí, lập danh sách phỏng vấn, gửi thư báo cho người không đạt.'],
    [1, '6. Phỏng vấn, chấm điểm', 'Bộ phận đề nghị và phòng nhân sự cùng phỏng vấn ứng viên, chấm điểm theo phiếu đánh giá, cùng ký biên bản.', [], { span: 3 }],
    [0, '?7. Duyệt tuyển', 'Giám đốc duyệt người trúng tuyển, mức lương và thời gian thử việc theo biên bản phỏng vấn.'],
    [3, '8. Thử việc', 'Người trúng tuyển ký hợp đồng thử việc, nhận mục tiêu công việc và người hướng dẫn.', [], OUT],
    [1, '?9. Đánh giá thử việc', 'Bộ phận đề nghị và phòng nhân sự so kết quả thử việc với mục tiêu đã giao, cùng ký phiếu đánh giá. Không đạt thì chọn lại ứng viên từ bước 5.', [], { span: 2 }],
    [0, '(10. Ký hợp đồng', 'Giám đốc ký hợp đồng lao động. Phòng nhân sự lập hồ sơ nhân viên, báo kế toán đưa vào bảng lương.'],
  ], '1>2, 2>3:Duyệt, 2>1:Trả lại!dashed, 3>4, 4>5, 5>6, 6>7, 7>8:Duyệt, 7>6:Phỏng vấn thêm!dashed, 8>9, 9>10:Đạt, 9>5:Không đạt!dashed', { '2>3': 'down', '7>8': 'down', '8>9': 'down', '9>10': 'down', '9>5': 'left' }, { layout: { laneWidth: 180, descriptionWidth: 460 }, sub: 'Từ khi phát sinh nhu cầu đến khi ký hợp đồng lao động' }),

  'khoa-so': proc('Khóa sổ cuối tháng', ['Thủ quỹ, thủ kho', 'Kế toán phần hành', 'Kế toán tổng hợp', 'Kế toán trưởng'], [
    [1, '(1. Nhập đủ chứng từ', 'Nhập hết chứng từ phát sinh trong tháng, kiểm tra số thứ tự, không trùng, không bỏ số.', ['Ngày làm việc thứ 1', 'Bảng kê chứng từ']],
    [0, '2. Đối chiếu tiền, kho', 'Thủ quỹ, thủ kho đếm, kế toán phần hành so với sổ 111, 152, 155, 156 và so tiền gửi với sao kê ngân hàng. Kế toán tổng hợp chứng kiến, các bên ký biên bản.', ['Ngày làm việc thứ 2', 'Biên bản kiểm kê, bảng đối chiếu ngân hàng'], { span: 3 }],
    [1, '3. Đối chiếu công nợ', 'So số dư 131, 331 với xác nhận của khách hàng, nhà cung cấp. Khoản lệch được ghi nguyên nhân và điều chỉnh trong kỳ.', ['Ngày làm việc thứ 2', 'Biên bản đối chiếu công nợ']],
    [2, '4. Phân bổ, trích trước', 'Tính khấu hao, giá xuất kho, giá thành. Phân bổ chi phí trả trước, trích trước chi phí.', ['Ngày làm việc thứ 3', 'Bảng khấu hao, bảng phân bổ']],
    [2, '5. Kết chuyển', 'Khấu trừ 133 với 3331. Kết chuyển doanh thu, giá vốn, chi phí sang 911, chuyển lãi hoặc lỗ sang 421.', ['Ngày làm việc thứ 4', 'Phiếu kế toán'], POST],
    [2, '?6. Số liệu khớp?', 'Kiểm tra tổng phát sinh Nợ bằng tổng phát sinh Có, số dư sổ cái bằng tổng số dư các sổ chi tiết.', ['Ngày làm việc thứ 4', 'Bảng cân đối số phát sinh']],
    [3, '?7. Soát xét', 'So kết quả với tháng trước và kế hoạch, yêu cầu giải trình khoản biến động lớn. Kế toán trưởng ký báo cáo.', ['Ngày làm việc thứ 5', 'Báo cáo tháng']],
    [3, '(8. Khóa kỳ', 'Khóa kỳ trên phần mềm và sao lưu dữ liệu. Mở lại kỳ phải có phiếu do kế toán trưởng ký.', ['Ngày làm việc thứ 5', 'Biên bản khóa sổ'], POST],
  ], '1>2, 2>3, 3>4, 4>5, 5>6, 6>7:Khớp, 6>3:Lệch!dashed, 7>8:Duyệt, 7>4:Điều chỉnh!dashed', { '6>7': 'down', '7>4': 'down' }, { ...TIME, layout: { laneWidth: 170 }, sub: 'Ngày tính từ đầu tháng sau, sửa theo lịch khóa sổ của đơn vị' }),

  'khieu-nai': proc('Xử lý khiếu nại của khách hàng', ['Khách hàng', 'Chăm sóc khách hàng', 'Bộ phận liên quan', '!Chuyển cấp giám đốc'], [
    [0, '(1. Khiếu nại', 'Khách hàng gửi qua điện thoại, thư điện tử hoặc tại cửa hàng, kèm số hóa đơn và ảnh chụp hàng hóa.', [], OUT],
    [1, '2. Tiếp nhận, phân loại', 'Cấp mã theo dõi và báo cho khách hàng trong ngày. Phân loại theo chất lượng hàng, giao hàng, giá hoặc công nợ.'],
    [2, '3. Xác minh', 'Kiểm tra đơn hàng, phiếu giao hàng, phiếu bảo hành và hàng thực tế. Trưởng bộ phận ký báo cáo nguyên nhân.'],
    [1, '?4. Trong thẩm quyền?', 'So giá trị bồi hoàn dự kiến với hạn mức công ty giao cho bộ phận chăm sóc khách hàng.'],
    [3, '5. Giám đốc quyết định', 'Giám đốc nghe báo cáo của hai bộ phận, quyết định mức bồi hoàn và người làm việc trực tiếp với khách hàng.', [], CHECK],
    [1, '6. Đề xuất phương án', 'Soạn văn bản nêu phương án đổi hàng, giảm giá hoặc hoàn tiền, ngày thực hiện và gửi khách hàng.'],
    [0, '?7. Đồng ý phương án?', 'Khách hàng xác nhận bằng văn bản hoặc thư điện tử. Không đồng ý thì chuyển giám đốc xem xét lại.', [], OUT],
    [2, '8. Thực hiện phương án', 'Kho đổi hàng, kế toán lập chứng từ giảm giá hoặc hoàn tiền theo phương án khách hàng đã xác nhận.'],
    [1, '(9. Đóng hồ sơ', 'Gọi khách hàng xác nhận kết quả, ghi nguyên nhân, biện pháp phòng ngừa và lưu hồ sơ khiếu nại.', [], POST],
  ], '1>2, 2>3, 3>4, 4>5:Vượt hạn mức, 4>6:Trong hạn mức, 5>6, 6>7, 7>8:Đồng ý, 7>5:Không đồng ý!dashed, 8>9', { '7>8': 'down', '8>9': 'down' }, { layout: { laneWidth: 168, descriptionWidth: 460 }, sub: 'Làn viền đứt là trường hợp ngoại lệ phải chuyển cấp' }),

  'kiem-ke': proc('Kiểm kê hàng tồn kho', ['Giám đốc', 'Thủ kho', 'Tổ kiểm kê', 'Kế toán kho'], [
    [3, '(1. Kế hoạch kiểm kê', 'Ghi ngày kiểm kê, phạm vi kho, danh sách tổ kiểm kê. Giám đốc ký quyết định kiểm kê.'],
    [1, '2. Sắp xếp hàng', 'Xếp hàng theo mã, dán thẻ vị trí, ghi hết phiếu nhập, phiếu xuất vào thẻ kho. Ngừng nhập, xuất khi đếm.'],
    [1, '3. Đếm hàng thực tế', 'Thủ kho chỉ vị trí, tổ kiểm kê đếm, kế toán kho ghi phiếu đếm. Mỗi mã hàng đếm hai lượt, mỗi lượt một phiếu.', [], { span: 3 }],
    [2, '?4. Số đếm khớp?', 'So hai phiếu đếm của cùng mã hàng, lệch thì đếm lại trước khi rời kho. Khớp thì lập biên bản kiểm kê, thủ kho và tổ kiểm kê cùng ký.'],
    [3, '?5. Khớp sổ?', 'So số thực tế với sổ chi tiết 152, 155, 156 tại cùng thời điểm, lập bảng chênh lệch. Khớp hết thì chuyển thẳng đến bước 8.'],
    [1, '6. Giải trình chênh lệch', 'Thủ kho ghi nguyên nhân từng mã hàng: nhầm mã, thiếu phiếu, hao hụt hoặc hư hỏng, kèm chứng từ liên quan.'],
    [0, '?7. Duyệt phương án', 'Giám đốc duyệt phương án ghi tăng, ghi giảm hoặc bồi thường theo biên bản có chữ ký các bên.'],
    [3, '(8. Ghi sổ, lưu hồ sơ', 'Có chênh lệch thì ghi điều chỉnh số lượng, giá trị theo phương án đã duyệt. Lưu quyết định, phiếu đếm, các biên bản và bảng chênh lệch theo kỳ kiểm kê.', [], POST],
  ], '1>2, 2>3, 3>4, 4>5:Khớp, 4>3:Lệch!dashed, 5>6:Chênh lệch, 5>8:Khớp, 6>7, 7>8:Duyệt, 7>6:Làm rõ!dashed', { '4>3': 'left', '7>8': 'down' }, { layout: { laneWidth: 166, descriptionWidth: 460 }, sub: 'Dùng cho kiểm kê định kỳ và kiểm kê đột xuất' }),
};

export const ERDS = {
  'ban-hang': erd('CSDL bán hàng', [
    ['KhachHang', 'Khách hàng | Mỗi dòng là một khách hàng', 40, 40, ['pk id: bigint', 'uk ma_khach: varchar(20)', 'ten_khach: nvarchar(200)', 'dia_chi: nvarchar(255)', 'han_muc_no: decimal(18,2)']],
    ['NhanVien', 'Nhân viên bán hàng | Mỗi dòng là một nhân viên', 40, 300, ['pk id: bigint', 'uk ma_nv: varchar(20)', 'ho_ten: nvarchar(100)', 'nhom_ban_hang: nvarchar(50)', 'con_lam_viec: bit']],
    ['DonHang', 'Đơn hàng | Mỗi dòng là một đơn đặt hàng', 380, 150, ['pk id: bigint', 'uk so_don: varchar(20)', 'ngay_dat: date', 'fk khach_hang_id: bigint > KhachHang.id', 'fk nhan_vien_id: bigint > NhanVien.id', 'tong_tien: decimal(18,2)', 'trang_thai: varchar(20)']],
    ['ChiTietDon', 'Chi tiết đơn hàng | Mỗi dòng là một mặt hàng trong đơn', 720, 40, ['pk id: bigint', 'fk don_hang_id: bigint > DonHang.id', 'fk san_pham_id: bigint > SanPham.id', 'so_luong: decimal(18,2)', 'don_gia: decimal(18,2)', 'thanh_tien: decimal(18,2)']],
    ['ThanhToan', 'Thanh toán | Mỗi dòng là một lần thu tiền', 720, 300, ['pk id: bigint', 'fk don_hang_id: bigint > DonHang.id', 'ngay_thu: date', 'so_tien: decimal(18,2)', 'hinh_thuc: varchar(20)', 'so_chung_tu: varchar(20)']],
    ['SanPham', 'Sản phẩm | Mỗi dòng là một mã hàng', 1060, 40, ['pk id: bigint', 'uk ma_hang: varchar(20)', 'ten_hang: nvarchar(200)', 'don_vi_tinh: nvarchar(20)', 'gia_ban: decimal(18,2)', 'con_ban: bit']],
  ], { sub: 'Kiểu dữ liệu ghi theo SQL Server, sửa theo hệ quản trị đang dùng' }),

  'sao': erd('Mô hình sao bán hàng', [
    ['Dim_Ngay', 'Dim_Ngay | Lịch, mỗi dòng là một ngày', 40, 40, ['pk Ngay: date', 'Thang: int', 'Quy: int', 'Nam: int', 'Ngay_Lam_Viec: bit']],
    ['Dim_Khach_Hang', 'Dim_Khach_Hang | Mỗi dòng là một khách hàng', 40, 300, ['pk Ma_Khach: varchar(20)', 'Ten_Khach: nvarchar(200)', 'Nhom_Khach: nvarchar(50)', 'Tinh_Thanh: nvarchar(50)']],
    ['Fact_Ban_Hang', 'Fact_Ban_Hang | Mỗi dòng là một mặt hàng trên hóa đơn', 420, 120, ['fk Ngay: date > Dim_Ngay.Ngay', 'fk Ma_Khach: varchar(20) > Dim_Khach_Hang.Ma_Khach', 'fk Ma_Hang: varchar(20) > Dim_San_Pham.Ma_Hang', 'fk Ma_Kenh: varchar(10) > Dim_Kenh_Ban.Ma_Kenh', 'So_Hoa_Don: varchar(20)', 'So_Luong: decimal(18,2)', 'Doanh_Thu: decimal(18,2)', 'Gia_Von: decimal(18,2)']],
    ['Dim_San_Pham', 'Dim_San_Pham | Mỗi dòng là một mã hàng', 800, 40, ['pk Ma_Hang: varchar(20)', 'Ten_Hang: nvarchar(200)', 'Nhom_Hang: nvarchar(50)', 'Don_Vi_Tinh: nvarchar(20)']],
    ['Dim_Kenh_Ban', 'Dim_Kenh_Ban | Mỗi dòng là một kênh bán', 800, 300, ['pk Ma_Kenh: varchar(10)', 'Ten_Kenh: nvarchar(50)', 'Loai_Kenh: nvarchar(20)']],
  ], { sub: 'Bảng sự kiện ở giữa, bảng danh mục xung quanh. Sửa tên cột theo báo cáo đang làm' }),

  'ke-toan': erd('CSDL phần mềm kế toán', [
    ['KyKeToan', 'Kỳ kế toán | Mỗi dòng là một tháng', 40, 40, ['pk id: int', 'uk ma_ky: char(7)', 'tu_ngay: date', 'den_ngay: date', 'da_khoa: bit', 'ngay_khoa: date']],
    ['LoaiChungTu', 'Loại chứng từ | Mỗi dòng là một loại chứng từ', 40, 300, ['pk id: int', 'uk ma_loai: varchar(10)', 'ten_loai: nvarchar(100)', 'so_tiep_theo: int']],
    ['ChungTu', 'Chứng từ | Mỗi dòng là một chứng từ kế toán', 380, 150, ['pk id: bigint', 'uk so_chung_tu: varchar(20)', 'ngay_chung_tu: date', 'fk ky_id: int > KyKeToan.id', 'fk loai_id: int > LoaiChungTu.id', 'dien_giai: nvarchar(255)', 'trang_thai: varchar(20)']],
    ['ButToan', 'Bút toán | Mỗi dòng là một vế Nợ hoặc một vế Có', 720, 150, ['pk id: bigint', 'fk chung_tu_id: bigint > ChungTu.id', 'fk tai_khoan_id: int > TaiKhoan.id', 'fk doi_tuong_id: bigint > DoiTuong.id', 'phat_sinh_no: decimal(18,2)', 'phat_sinh_co: decimal(18,2)', 'ghi_chu: nvarchar(255)']],
    ['TaiKhoan', 'Hệ thống tài khoản | Mỗi dòng là một tài khoản', 1060, 40, ['pk id: int', 'uk so_hieu: varchar(10)', 'ten_tai_khoan: nvarchar(200)', 'fk tai_khoan_cha_id: int > TaiKhoan.id', 'tinh_chat: varchar(10)', 'theo_doi_tuong: bit']],
    ['DoiTuong', 'Đối tượng | Mỗi dòng là một đối tượng công nợ', 1060, 300, ['pk id: bigint', 'uk ma_doi_tuong: varchar(20)', 'ten_doi_tuong: nvarchar(200)', 'loai: varchar(20)', 'ma_so_thue: varchar(20)', 'dia_chi: nvarchar(255)'], { width: 270 }],
  ], { sub: 'Kiểu dữ liệu ghi theo SQL Server, sửa theo hệ quản trị đang dùng' }),

  'nhan-su': erd('CSDL nhân sự và chấm công', [
    ['HopDong', 'Hợp đồng lao động | Mỗi dòng là một hợp đồng', 40, 40, ['pk id: bigint', 'uk so_hop_dong: varchar(30)', 'fk nhan_vien_id: bigint > NhanVien.id', 'loai_hop_dong: varchar(20)', 'ngay_bat_dau: date', 'ngay_ket_thuc: date', 'muc_luong: decimal(18,2)']],
    ['DonNghi', 'Đơn nghỉ phép | Mỗi dòng là một lần xin nghỉ', 40, 320, ['pk id: bigint', 'fk nhan_vien_id: bigint > NhanVien.id', 'tu_ngay: date', 'den_ngay: date', 'loai_nghi: varchar(20)', 'trang_thai: varchar(20)']],
    ['NhanVien', 'Nhân viên | Mỗi dòng là một người lao động', 380, 160, ['pk id: bigint', 'uk ma_nv: varchar(20)', 'ho_ten: nvarchar(100)', 'ngay_sinh: date', 'fk phong_ban_id: int > PhongBan.id', 'chuc_danh: nvarchar(100)', 'ngay_vao_lam: date']],
    ['ChamCong', 'Chấm công | Mỗi người, mỗi ngày, mỗi ca một dòng', 720, 40, ['pk id: bigint', 'fk nhan_vien_id: bigint > NhanVien.id', 'fk ca_lam_id: int > CaLam.id', 'ngay_cong: date', 'gio_vao: time', 'gio_ra: time', 'so_gio_cong: decimal(5,2)']],
    ['PhongBan', 'Phòng ban | Mỗi dòng là một phòng ban', 720, 320, ['pk id: int', 'uk ma_phong: varchar(20)', 'ten_phong: nvarchar(100)', 'fk phong_cap_tren_id: int > PhongBan.id', 'ngay_thanh_lap: date']],
    ['CaLam', 'Ca làm | Mỗi dòng là một ca', 1060, 40, ['pk id: int', 'uk ma_ca: varchar(10)', 'ten_ca: nvarchar(50)', 'gio_bat_dau: time', 'gio_ket_thuc: time', 'phut_nghi_giua_ca: int']],
  ], { sub: 'Kiểu dữ liệu ghi theo SQL Server, sửa theo hệ quản trị đang dùng' }),
};
