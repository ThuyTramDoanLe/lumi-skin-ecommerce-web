# LUMI SKIN — Functional Specification

> **Mục đích:** Tài liệu mô tả hành vi được xác nhận từ source code React frontend và Spring Boot backend, làm cơ sở viết Test Plan/Test Case. Không suy đoán các chức năng chưa có.

## 1. Phạm vi và module đã triển khai

| Module | Chức năng xác nhận từ source |
| --- | --- |
| Điều hướng/UI | React SPA có các route Home, Shop, Login, Register, Bag, Checkout, My Orders, Admin và các trang nội dung footer. `public/_redirects` chuyển mọi route Netlify về `index.html`. |
| Authentication | Đăng ký, đăng nhập, phát JWT, tự khôi phục phiên từ `localStorage`, đăng xuất và xử lý JWT 401. |
| Catalog | Tải category/product từ API; lọc theo category ở client; tìm theo tên, mô tả hoặc category ở client; xem chi tiết sản phẩm và gallery ảnh. |
| Cart | Thêm sản phẩm, cập nhật số lượng, xóa; đồng bộ bằng API với cart thuộc tài khoản hiện tại. |
| Checkout | Nhập người nhận, số điện thoại, địa chỉ tự do, ghi chú và chọn CASH/CARD; tạo order. |
| Orders | User xem danh sách đơn của mình và phần chi tiết giao hàng/thanh toán. Admin xem mọi đơn, lọc/đổi trạng thái. |
| Admin catalog | Xem user, thêm/sửa/xóa product, upload nhiều ảnh, chọn ảnh chính và xóa ảnh. Category CRUD API tồn tại; UI Admin hiện chỉ chọn category có sẵn khi thêm product. |
| Product images | Backend lưu tên file trong database, file ảnh vào `project.image`; cung cấp endpoint ảnh public. |

## 2. Business rules và validation

### 2.1 Đăng ký và đăng nhập

#### Đăng ký tài khoản (`POST /api/register`)

- Form có sáu input/điều khiển: `fullName`, `mobileNumber`, `email`, `password`, `confirmPassword`, `termsAccepted`. Tất cả đều bắt buộc tại frontend.
- `fullName` được trim và tách theo khoảng trắng. Phải có ít nhất **hai phần**; phần cuối gửi thành `firstName`, các phần trước gửi thành `lastName`. Ví dụ `Nguyễn Thị An` gửi `firstName: "An"`, `lastName: "Nguyễn Thị"`.
- Backend yêu cầu `firstName` và `lastName` không rỗng, tối đa 50 ký tự mỗi trường, bắt đầu bằng chữ Unicode và chỉ chứa chữ, khoảng trắng, dấu chấm, nháy đơn hoặc gạch nối (`^[\p{L}][\p{L} .'-]*$`).
- `mobileNumber` phải khớp chính xác `^0\d{9}$`: 10 chữ số và bắt đầu bằng `0`. Frontend có cả HTML `pattern` và kiểm tra JavaScript trước khi gọi API; backend kiểm tra lại cùng biểu thức.
- Email dùng `type="email"` tại frontend; backend yêu cầu không rỗng và `@Email`. Không có rule source-code xác nhận giới hạn độ dài email riêng.
- Password: frontend yêu cầu ít nhất 8 ký tự, có tối thiểu một chữ và một số. Backend yêu cầu 8–72 ký tự và cùng điều kiện chữ/số. Backend mã hóa password bằng BCrypt trước khi lưu.
- `confirmPassword` chỉ so sánh với `password` tại frontend, **không gửi trong JSON** và backend không biết trường này.
- `termsAccepted` là checkbox chỉ được kiểm tra tại frontend, **không gửi lên backend**. Hai liên kết mở trang Điều khoản và Chính sách bảo mật trong SPA.
- Request JSON thực tế chỉ có 5 trường: `firstName`, `lastName`, `mobileNumber`, `email`, `password`.
- Backend gán role `USER` mặc định và tạo một cart rỗng khi đăng ký thành công. Frontend không gửi address khi đăng ký; địa chỉ giao hàng được nhập tại Checkout.
- Email trùng được service chuyển thành `400` với message `User already exists with emailId: <email>`.
- Thành công trả `201` và JWT. Frontend lưu JWT/email, đặt role mặc định `USER`, sau đó kiểm tra role, gọi `/api/public/me`, tải cart + orders, rồi chuyển tới Shop. Nếu một bước hậu xử lý này lỗi, giao diện vẫn hiển thị lỗi và chưa điều hướng tới Shop.

**Contract API đăng ký**

```json
POST /api/register
Content-Type: application/json

{
  "firstName": "An",
  "lastName": "Nguyễn Thị",
  "mobileNumber": "0912345678",
  "email": "an@example.com",
  "password": "Abcd1234"
}
```

| Tình huống | HTTP | Response xác nhận từ source |
| --- | --- | --- |
| Tạo thành công | `201 Created` | `{ "jwt-token": "<JWT>" }` |
| Sai `@Valid` field backend | `400 Bad Request` | JSON map, ví dụ `{ "mobileNumber": "Mobile number must have 10 digits and begin with 0" }` |
| Email trùng | `400 Bad Request` | `{ "message": "User already exists with emailId: ...", "status": false }` |
| Lỗi kết nối theo frontend | Không có HTTP response | UI hiển thị `Không thể kết nối máy chủ. Vui lòng thử lại sau.` |

**Lưu ý cho API test:** Có thể gửi trực tiếp JSON không có `confirmPassword`/`termsAccepted`; endpoint vẫn xử lý vì hai điều kiện này chỉ tồn tại ở frontend. Ngược lại, API test phải luôn gửi `firstName` và `lastName` tách riêng, không gửi `fullName`.

#### Đăng nhập và session

- Đăng nhập dùng `POST /api/login` với `email,password`; success trả JWT. Frontend đổi chuỗi `Bad credentials` thành `Email hoặc mật khẩu không đúng.`
- JWT được gửi qua `Authorization: Bearer <token>`. Khi API trả 401, frontend xóa token/email/role/cartId local và chuyển Login.
- Khi chuyển tài khoản, đăng ký mới hoặc đăng xuất, form Checkout được reset để không dùng địa chỉ của phiên trước.

### 2.2 Catalog và product

- Product có tên bắt buộc, tối thiểu 3 ký tự; description bắt buộc, tối thiểu 6 ký tự.
- Product có `price`, `discount`, `quantity`, `specialPrice`; `specialPrice = price - (discount/100 * price)` khi tạo/sửa.
- Backend chặn tạo product trùng **trong cùng category** khi đồng thời trùng product name và description.
- Danh sách Shop tải categories, rồi gọi product theo từng category; dữ liệu catalog trong React là dữ liệu API, không có catalog hard-code.
- Tìm kiếm ở Shop không gọi API: lọc không phân biệt hoa thường trên `productName`, `description`, `category` đã tải.
- Gallery dùng ảnh chính (`image`) và `images[]`, loại trùng URL. Nếu không có ảnh hợp lệ UI hiển thị “Chưa có ảnh sản phẩm”.
- Upload frontend chỉ nhận `image/png`, `image/jpeg`, `image/webp`; backend giới hạn từng file 10 MB, tổng request 10 MB.

### 2.3 Cart

- Chỉ role `USER` được POST/PUT/DELETE cart; UI cũng chặn Admin mua hàng.
- User chỉ đọc được cart khi `emailId` trên URL khớp JWT subject; controller trả 403 nếu khác.
- Thêm sản phẩm: product phải tồn tại, chưa có trong cart, còn hàng và quantity yêu cầu không vượt tồn kho.
- Khi thêm cart, tồn kho product giảm ngay; cart total tăng theo `specialPrice * quantity`.
- Khi update quantity, backend chặn quantity vượt tồn kho hiện có; tồn kho được cộng/trừ theo phần chênh lệch.
- Xóa item sẽ hoàn lại quantity vào tồn kho và trừ total cart.
- UI giới hạn số lượng không thấp hơn 1 khi thêm/điều chỉnh; update quantity `<= 0` gọi API xóa.

### 2.4 Checkout và order

- Checkout chỉ khả dụng với user đã đăng nhập và giỏ không rỗng.
- `recipientName`: bắt buộc, trim, 2–120 ký tự.
- `recipientPhone`: bắt buộc, `^0\d{9}$`.
- `shippingAddress`: bắt buộc, trim, 10–500 ký tự. Địa chỉ là một trường tự do; không có dropdown tỉnh/xã/phường.
- `orderNote`: không bắt buộc, tối đa 500 ký tự.
- UI chỉ cung cấp payment method `CASH` hoặc `CARD`; backend nhận `paymentMethod` là path variable và không có whitelist xác nhận.
- Phí giao hàng UI là 30.000 ₫ nếu subtotal dưới 600.000 ₫; từ 600.000 ₫ miễn phí. Backend order lưu `cart.totalPrice`; source không xác nhận backend lưu/cộng phí giao hàng.
- Tạo order: cart phải thuộc đúng email JWT và có item; status khởi tạo là `Order Accepted`; order date dùng ngày server (`LocalDate.now()`).
- Order item chụp lại quantity, discount, product price tại thời điểm checkout. Sau khi tạo order, cart items bị xóa.

### 2.5 Order và Admin

- User chỉ đọc list/detail order khi `emailId` URL khớp JWT subject; khác email trả 403.
- Admin đọc danh sách order có pagination. UI Admin dùng các trạng thái: `Order Accepted`, `Confirmed`, `Shipping`, `Delivered`, `Cancelled`.
- Admin update status bằng URL path parameter. Backend không whitelist status hoặc kiểm tra chuyển trạng thái hợp lệ.
- Admin dashboard có nút xóa product với `window.confirm` ở frontend; API xóa product cũng xóa item tương ứng trong cart bằng service.
- API xóa user là admin-only. UI hiện chỉ liệt kê user và nêu rõ xóa user chưa bật để bảo toàn lịch sử order.

## 3. API endpoint

`Authorization` dưới đây nghĩa là `Bearer JWT`. Các endpoint `/api/public/**` nhìn chung yêu cầu token theo `SecurityConfig`, trừ `/api/public/images/**`; một số ghi rõ rule ownership.

| Method | Endpoint | Auth / quyền | Request chính | Response chính |
| --- | --- | --- | --- | --- |
| POST | `/api/register` | Public | `firstName,lastName,mobileNumber,email,password`; `confirmPassword` và terms không thuộc API | `201`, `{ "jwt-token": "..." }`; `400` validation map/APIResponse |
| POST | `/api/login` | Public | `email,password` | `200`, `{ "jwt-token": "..." }` |
| GET | `/api/public/me` | JWT | — | `200` SessionUserDTO: userId, name, email, mobileNumber, cartId |
| GET | `/api/public/categories` | Public (GET only) | pagination/sort query | `302`, CategoryResponse (`content`, paging metadata) |
| GET | `/api/public/products` | Public (GET only) | pagination/sort query | `302`, ProductResponse |
| GET | `/api/public/categories/{categoryId}/products` | Public (GET only) | pagination/sort query | `302`, ProductResponse |
| GET | `/api/public/products/keyword/{keyword}` | Public (GET only) | pagination/sort query | `302`, ProductResponse |
| GET | `/api/public/images/{fileName}` | Public | — | `200` image bytes; `400` unsafe filename; `404` missing file |
| POST | `/api/public/carts/{cartId}/products/{productId}/quantity/{quantity}` | USER JWT; cart ownership checked | path values | `201`, CartDTO |
| GET | `/api/public/users/{emailId}/carts/{cartId}` | JWT; email must equal token subject | — | `200` CartDTO; `403` wrong email |
| PUT | `/api/public/carts/{cartId}/products/{productId}/quantity/{quantity}` | USER JWT; cart ownership checked | path values | `200`, CartDTO |
| DELETE | `/api/public/carts/{cartId}/product/{productId}` | USER JWT; cart ownership checked | — | `200`, status string |
| POST | `/api/public/users/{emailId}/carts/{cartId}/payments/{paymentMethod}/order` | USER JWT; email must equal token subject | CheckoutRequestDTO | `201`, OrderDTO; `403` wrong email |
| GET | `/api/public/users/{emailId}/orders` | JWT; email must equal token subject | — | `200`, `OrderDTO[]` |
| GET | `/api/public/users/{emailId}/orders/{orderId}` | JWT; email must equal token subject | — | `200`, OrderDTO |
| GET | `/api/admin/users` | ADMIN JWT | pagination/sort query | `302`, UserResponse |
| DELETE | `/api/admin/users/{userId}` | ADMIN JWT | — | `200`, status string |
| GET | `/api/admin/carts` | ADMIN JWT | — | `200`, `CartDTO[]` |
| GET | `/api/admin/orders` | ADMIN JWT | pagination/sort query | `200`, OrderResponse |
| PUT | `/api/admin/users/{emailId}/orders/{orderId}/orderStatus/{orderStatus}` | ADMIN JWT | path values | `200`, OrderDTO |
| POST | `/api/admin/category` | ADMIN JWT | Category entity | `201`, CategoryDTO |
| PUT / DELETE | `/api/admin/categories/{categoryId}` | ADMIN JWT | Category entity for PUT | `200` |
| POST | `/api/admin/categories/{categoryId}/product` | ADMIN JWT | Product entity | `201`, ProductDTO |
| PUT / DELETE | `/api/admin/products/{productId}` | ADMIN JWT | Product entity for PUT | `200` |
| PUT | `/api/admin/products/{productId}/image` | ADMIN JWT | multipart field `image` | `200`, ProductDTO |
| POST | `/api/admin/products/{productId}/images` | ADMIN JWT | multipart field `images` | `200`, ProductDTO |
| PUT | `/api/admin/products/{productId}/images/{imageId}/primary` | ADMIN JWT | — | `200`, ProductDTO |
| DELETE | `/api/admin/products/{productId}/images/{imageId}` | ADMIN JWT | — | `200`, ProductDTO |
| CRUD | `/api/admin/address(es)` | ADMIN JWT | Address / AddressDTO | `201` create, `302` get, `200` update/delete |

### Response data chính

- **ProductDTO:** productId, productName, description, price, discount, specialPrice, quantity, image, sku, category, `images[]`.
- **CartDTO:** cartId, totalPrice, products, `itemQuantities` map (`productId → quantity`).
- **OrderDTO:** orderId, email, recipientName, recipientPhone, shippingAddress, orderNote, orderDate, totalAmount, orderStatus, payment, orderItems.
- Các list có pagination trả `content`, `pageNumber`, `pageSize`, `totalElements`, `totalPages`, `lastPage`.

## 4. Luồng nghiệp vụ chính

```text
Register/Login
  → nhận JWT, lưu jwtToken + email trên browser
  → GET /api/public/me lấy cartId
  → GET cart + orders; catalog đã có thể tải công khai cho Guest/User
  → Shop: lọc/tìm client-side → Product detail
  → POST/PUT/DELETE cart (USER)
  → Checkout: validate delivery data + payment
  → POST create order
  → cart rỗng → GET user orders → My Orders / order detail
```

Admin đăng nhập được nhận diện bằng cách frontend gọi `GET /api/admin/users?pageSize=1`: response hợp lệ được coi là ADMIN; sau đó tải user, product và orders. Admin không được đi vào UI Bag/Checkout/My Orders.

## 5. Phân quyền

| Khả năng | Guest | User | Admin |
| --- | --- | --- | --- |
| Home/Shop UI | Có | Có | Có |
| Đăng ký/đăng nhập | Có | Có thể đăng xuất | Có thể đăng xuất |
| Đọc ảnh product | Có | Có | Có |
| Tải catalog qua API (GET) | Có | Có | Có |
| Cart: thêm/sửa/xóa | Không | Có, chỉ cart của mình | Không |
| Đặt đơn/xem đơn cá nhân | Không | Có, chỉ email trong JWT | Không theo UI; backend GET public fall-through có thể cho phép read request nếu route USER_URLS |
| Quản trị user/category/product/order/address | Không | Không | Có |

## 6. Chức năng chưa hoàn thiện hoặc chưa rõ từ source

- Không có payment gateway; `CASH`/`CARD` chỉ được lưu như chuỗi payment method, không có xử lý giao dịch thực.
- Không có backend shipping fee; con số giao hàng chỉ tính ở UI Order Summary.
- Không có voucher, wishlist, review/rating, search API được gọi từ UI, email verification, quên/đổi password, order cancellation bởi user, tracking vận chuyển hoặc tồn kho reservation độc lập.
- UI Admin không có màn category CRUD hay nút xóa user dù API có tồn tại.
- User profile/address API tồn tại nhưng UI không có profile/address book; checkout dùng một ô địa chỉ tự do và dữ liệu chỉ là snapshot trong Order.
- Chưa xác nhận từ source code có migration/versioning database hoặc automated API/UI test ngoài Spring Boot context test mặc định.
- Chưa xác nhận từ source code có phương án storage bền vững cho file ảnh khi deploy. Backend dùng `project.image` (mặc định `images/`).

## 7. Rủi ro kỹ thuật ưu tiên kiểm thử

1. **Image persistence khi deploy:** file product image nằm filesystem theo `PROJECT_IMAGE_DIR`; production cần kiểm thử restart/redeploy để chắc ảnh không 404.
2. **Tồn kho khi checkout:** add-to-cart đã trừ tồn kho, sau đó checkout lại gọi delete cart (hoàn tồn) và trừ tiếp. Cần regression test kỹ số lượng sau add/update/delete/order và các trường hợp nhiều item.
3. **Concurrency:** chưa thấy locking/optimistic version cho stock/cart; hai user đồng thời mua gần hết hàng có nguy cơ oversell hoặc số lượng sai.
4. **Order status:** endpoint Admin nhận string tự do; cần test status bất kỳ, URL encoded status và các transition không hợp lệ.
5. **Authorization ownership:** test user A truy cập/sửa cart hoặc orders bằng email/cart/order của user B; test Admin gọi mutation cart/order user.
6. **Validation biên:** số lượng 0/âm/rất lớn; discount âm/>100; price âm; filename có path traversal; file sai MIME/quá 10 MB; text checkout ở min/max và whitespace.
7. **Pagination/sort input:** test page number/size âm, sortBy không hợp lệ, category trống và keyword không tìm thấy.
8. **Frontend role detection:** role được suy ra từ endpoint `/api/admin/users`; test backend lỗi mạng/403/401 và refresh route Admin.
9. **Session:** JWT hết hạn/invalid và đổi account trên cùng browser; phải xóa cart/address/order state đúng user.
10. **Production integration:** test Netlify build nhận `VITE_API_BASE_URL`, CORS với domain Netlify và direct SPA routes (`/login`, `/register`, `/checkout`).

## Nguồn xác nhận

- Frontend: `src/AppLumi.jsx`, `public/_redirects`, `.env.production`.
- Backend: controller/service/entity/DTO/security trong `src/main/java/com/app`, và `src/main/resources/application.properties`.
