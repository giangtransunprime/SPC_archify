export default {
flow: `---
title: Duyệt chi
---
flowchart TD
  A([Bắt đầu]) --> B[/Nhận đề nghị<br/>thanh toán/]
  B --> C{Đủ chứng từ?}
  C -->|Có| D[Trình giám đốc]
  C -- Không --> E["Trả lại (bổ sung)"]
  E -.-> B
  subgraph kt [Phòng kế toán]
    D ==> F[[Lập phiếu chi]] --> G[(Sổ kế toán)]
    F & G --> H((Xong))
  end
  classDef do fill:#fee,stroke:#c00
  class E do
  style G fill:#eef; H --- I>Ghi chú]`,
flowlr: 'graph LR; a-->b; b--chữ dài một chút-->c; c<-->d; a---d; x1 --x y1; subgraph one; b; c; end; one --> z',
seq: `sequenceDiagram
  autonumber
  actor KH as Khách hàng
  participant W as Trang web
  participant DB
  KH->>+W: Đặt hàng
  W->>DB: Lưu đơn
  Note over W,DB: Trong một giao dịch
  DB-->>W: Mã đơn
  alt Thanh toán ngay
    W->>KH: Mở trang thanh toán
    KH->>W: Trả tiền
  else Trả sau
    W->>KH: Gửi hóa đơn
  end
  W->>W: Ghi nhật ký
  W-->>-KH: Hoàn tất`,
er: `erDiagram
  KHACH_HANG ||--o{ DON_HANG : "đặt"
  DON_HANG ||--|{ CHI_TIET : gồm
  SAN_PHAM }|..o{ CHI_TIET : có
  KHACH_HANG {
    int id PK
    string ten "Tên đầy đủ"
    string email UK
  }
  DON_HANG { 
    int id PK
    int khach_id FK
  }`,
cls: `classDiagram
  class Animal {
    <<abstract>>
    +String name
    -int age
    +isMammal() bool
  }
  Animal <|-- Duck
  Animal <|-- Fish
  Duck "1" *-- "0..*" Egg : đẻ
  Duck : +swim(speed)
  Fish ..|> CanSwim
  class CanSwim { <<interface>> }
  List~T~ --> Animal`,
state: `stateDiagram-v2
  [*] --> Nhap
  Nhap --> ChoDuyet : gửi duyệt
  state "Chờ duyệt" as ChoDuyet
  state kq <<choice>>
  ChoDuyet --> kq
  kq --> DaDuyet: đồng ý
  kq --> Nhap: trả lại
  state DaDuyet {
    [*] --> Moi
    Moi --> DaChi
  }
  DaDuyet --> [*]`,
mind: `mindmap
  root((Quyết toán))
    Hóa đơn
      Đầu vào
      Đầu ra
    Chi phí[Chi phí không được trừ]
      Vượt mức
    Hồ sơ`,
gantt: `gantt
  title Kế hoạch
  dateFormat YYYY-MM-DD
  section Chuẩn bị
  Thu thập :done, a1, 2027-01-04, 5d
  Đối chiếu :a2, after a1, 3d
  section Nộp
  Lập tờ khai :crit, 2027-01-15, 2027-01-20
  Nộp :milestone, after a2, 0d`,
pie: `pie showData title Cơ cấu chi phí
  "Lương" : 42.5
  "Thuê nhà" : 20
  "Khác" : 37.5`,
line: `timeline
  title Lịch sử
  section Đầu
  2020 : Thành lập : Có 3 người
  2022 : Mở chi nhánh
       : Thêm kho`,
};
