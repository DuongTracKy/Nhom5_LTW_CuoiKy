# CGV Demo — React + TypeScript (TS/TSX)

**Dự án frontend học tập**, mô phỏng giao diện CGV từ bản React JS trước đó; không phải website chính thức CGV. Dữ liệu phim, rạp, ưu đãi, vé và tài khoản đều **giả lập**; không thu tiền thật, không giữ ghế thật.

## 1. Công nghệ được sử dụng

- React + Vite + TypeScript, React Router, CSS thuần.
- `interface`, `type`, `string`, `number`, `boolean`, mảng `string[]` — kiến thức TypeScript cơ bản.
- Props và state có kiểu; Hooks `useState`, `useEffect`, `useContext`.
- `useFetch<T>` là ví dụ generic đơn giản, lấy dữ liệu từ JSON thông qua `fetch` + `async/await`.
- Context quản lý đăng nhập và danh mục. Redux Toolkit quản lý ghế đang chọn trong `src/store/seats.ts`. API Express lưu vé vào MongoDB. Xem [hướng dẫn chạy cả hệ thống](../README.md) trước khi khởi động frontend.

## 2. Chạy bằng VS Code trên Windows

Mở **đúng thư mục có `package.json`** trong VS Code → Terminal (PowerShell) rồi chạy:

```powershell
npm.cmd install
npm.cmd run dev
```

Mở địa chỉ Vite in trong Terminal (thường `http://localhost:5173/`). Không nhấn đúp mở `index.html`.

Kiểm tra trước khi nộp:

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
```

Nếu `npm` bị chặn script PowerShell, hãy dùng **`npm.cmd`** như trên. Nếu `ENOENT package.json`, bạn đang mở sai thư mục. Không commit `node_modules/`, `dist/`.

## 3. Các chức năng

- `/` — trang chủ, banner, danh sách phim/ưu đãi.
- `/phim` — tìm kiếm và lọc phim.
- `/phim/:id` — chi tiết phim.
- `/rap` — danh sách rạp minh họa.
- `/uu-dai`, `/uu-dai/:id` — tin mới/ưu đãi và bài chi tiết thẻ cứng comeback.
- `/dang-nhap` — đăng nhập demo, form có validate.
- `/dat-ve/:id` — chọn rạp, ngày, suất, ghế, nhập điện thoại và đặt vé demo.
- `/ve-cua-toi` — lịch sử vé trong MongoDB và hủy vé.
- `*` — trang 404.

## 4. Bố cục mã nguồn

```text
cgv-react-typescript/
├── public/data/              JSON: movies, cinemas, offers
├── src/
│   ├── components/           Layout.tsx, MovieCard.tsx, OfferCard.tsx, Status.tsx
│   ├── context/              AppContext.tsx
│   ├── hooks/                useFetch.ts
│   ├── pages/                Home.tsx, Movies.tsx, Booking.tsx ...
│   ├── utils/                booking.ts
│   ├── types.ts              Movie, Offer, Cinema, User, Ticket
│   ├── App.tsx               React Router
│   ├── main.tsx              ReactDOM.createRoot
│   └── styles.css            CSS từ bản gốc, giữ nguyên giao diện
├── tests/booking.test.ts
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

### JavaScript vs TypeScript — ví dụ

```ts
// TypeScript: ghi rõ dữ liệu đầu vào và kiểu trả về
function calculateTotal(price: number, seats: string[]): number {
  return price * seats.length;
}

interface User {
  name: string;
  email: string;
}

const seats = useSelector((state: RootState) => state.seats);
const offers = useFetch<Offer[]>('/data/offers.json');
```

**Chú ý:** `interface` chỉ kiểm tra kiểu trong lúc viết/biên dịch; JSON đọc qua `fetch` vẫn là dữ liệu bên ngoài và chưa được validate runtime trong demo này.

## 5. GitHub nhóm (không ghi đè code thành viên khác)

Nếu repo nhóm đã tồn tại, **không chạy `git init` hay `git push --force` nữa**. Hãy sao lưu thay đổi, lấy cập nhật mới nhất từ `origin/main`, làm việc trên một nhánh riêng rồi tạo Pull Request. Nếu Git báo xung đột, cần giải quyết trước khi push. Một ví dụ sau khi đưa các file TS vào đúng thư mục repo và kiểm tra `git status`:

```powershell
git switch -c chuyen-sang-typescript
git add .
git commit -m "Convert CGV React frontend to TypeScript"
git push -u origin chuyen-sang-typescript
```

Sau đó mở Pull Request để nhóm xem xét và gộp vào `main`.

---

## Bản mở rộng: đăng ký, chọn ghế và trang Admin (React TypeScript)

Các file **mới**:

| File | Chức năng |
| --- | --- |
| `src/components/SeatMap.tsx` | Chọn ghế theo sức chứa phòng, hiển thị ghế đã được đặt thử |
| `src/components/CountdownTimer.tsx` | Bộ đếm 5 phút, hết giờ trở về trang phim |
| `src/components/ProtectedRoute.tsx` | Điều hướng nếu chưa đăng nhập hoặc thiếu quyền Admin |
| `src/components/AdminNav.tsx` | Menu điều hướng khu vực quản trị |
| `src/pages/Register.tsx` | Form đăng ký demo, kiểm tra email và mật khẩu nhập lại |
| `src/pages/admin/Dashboard.tsx` | Thống kê vé và doanh thu mô phỏng |
| `src/pages/admin/ManageMovies.tsx` | Thêm / sửa / xóa phim |
| `src/pages/admin/ManageRooms.tsx` | Thêm / sửa / xóa phòng chiếu |
| `src/pages/admin/ManageShowtimes.tsx` | Thêm / sửa / xóa lịch chiếu |
| `src/context/CatalogContext.tsx` | Dữ liệu phim, rạp, phòng, suất chiếu dùng chung |

**Trang đã sửa:** `App.tsx`, `main.tsx`, `types.ts`, `AppContext.tsx`, `Booking.tsx`, `Home.tsx`, `Movies.tsx`, `MovieDetail.tsx`, `Cinemas.tsx`, `Login.tsx`, `Layout.tsx` và `styles.css`.

### Chạy trên Windows và thử Admin

Từ thư mục gốc, làm theo [README của nhóm](../README.md) để khởi tạo lịch thử nghiệm,
tạo tài khoản và chạy cả hai phần. Mở `/admin/phim`, `/admin/phong` và
`/admin/suat-chieu` để quản lý dữ liệu. Mỗi phòng thuộc một rạp.
Giờ tham khảo trên phim chỉ dùng để hiển thị. Muốn bán vé phải tạo suất cụ thể.

### Đồng bộ ghế

Trang đặt vé đọc trạng thái từ API mỗi 15 giây và khi cửa sổ nhận lại tiêu điểm.
Bộ đếm giới hạn thời gian chọn ghế trên giao diện. Máy chủ xác nhận ghế khi gửi đơn.
Nếu có người mua trước, API trả 409 cùng danh sách ghế đã bán.
Khi hết 5 phút, ứng dụng xóa lựa chọn và trở về trang phim. Nút bắt đầu lại mở suất vừa xem.
