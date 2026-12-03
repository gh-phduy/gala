import type { GalaInvitationView } from '@/types/gala-event.type';
import { GALA_ART } from './gala-ornaments';

/**
 * Bộ vẽ thiệp mời duy nhất: ảnh hiện trên màn hình cũng chính là ảnh tải về.
 *
 * Tọa độ phần lời mời theo đúng bộ tạo thiệp acta-thiep-moi-2026.pages.dev. Nền
 * đã có sẵn tiêu đề, thời gian, địa điểm, số liệu, chữ ký; tạo bằng
 * `dev-tools/gala-hoa-tiet/thiep.cjs`.
 */
export const GALA_CARD_WIDTH = 1368;
export const GALA_CARD_HEIGHT = 2366;
export const GALA_CARD_BACKGROUND = '/dai-hoi-5-12/thiep-moi-nen.webp?v=2';

const CX = GALA_CARD_WIDTH / 2;
const NAVY = '#0B1A3D';
const BRONZE = '#84540A';

/** Tâm vòng nguyệt quế, nơi bản gốc đặt số 7. */
const PORTRAIT = { y: 702, radius: 130 };
const MEDAL = { y: 826, radius: 50 };
/** Khoảng dành cho tên: từ dưới danh xưng tới trên hình thoi. */
const NAME_AREA = { top: 951, bottom: 1056, maxWidth: 1140 };
/**
 * Hàng SĐT và bàn ghế, ngay trên khung ngày. Cùng bề rộng, chiều cao, vị trí
 * biểu tượng và vạch vàng với các khung in sẵn bên dưới.
 */
const ROW = { x: 87, y: 1177, width: 1195, height: 91, radius: 26, gap: 16 };
const ROW_ICON_X = 205;
const ROW_DIVIDER_X = 302;
const ROW_TEXT_X = 344;

// Biểu tượng Phone và IdCard của Lucide, khung 24 × 24.
const PHONE_ICON = [
  'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
];
const ID_CARD_ICON = [
  'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  'M11 11a2 2 0 1 1-4 0a2 2 0 1 1 4 0Z',
  'M6.17 15a3 3 0 0 1 5.66 0',
  'M16 10h2',
  'M16 14h2',
];

export interface GalaCardFonts {
  sans: string;
  script: string;
}

type CardContent = Pick<
  GalaInvitationView,
  'fullName' | 'gender' | 'actaCode' | 'phoneNumber' | 'seat'
>;

interface CardContact {
  icon: string[];
  value: string;
  /** Dòng nhỏ dưới SĐT, chỉ thành viên mới có. */
  note: string;
}

export function getGalaHonorific(gender?: string | null): string {
  const value = String(gender || '')
    .trim()
    .toLowerCase();
  if (value === 'male') return 'Ông';
  if (value === 'female') return 'Bà';
  return 'Ông/Bà';
}

export function formatGalaPhone(phone?: string | null): string {
  const value = String(phone || '').trim();
  return value.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
}

/**
 * Ô bên trái: SĐT kèm mã ACTA. Link chia sẻ công khai không có SĐT thì hiện mã
 * ACTA; không có cả hai thì bỏ ô này và ô bàn ghế chiếm cả hàng.
 */
function getCardContact({
  actaCode,
  phoneNumber,
}: CardContent): CardContact | null {
  const code = (actaCode || '').trim().toUpperCase();
  const phone = formatGalaPhone(phoneNumber);
  if (phone) {
    return {
      icon: PHONE_ICON,
      value: phone,
      note: code ? `Mã ACTA ${code}` : '',
    };
  }
  return code ? { icon: ID_CARD_ICON, value: code, note: '' } : null;
}

function getCardSeatLabel({ seat }: CardContent): string {
  return seat
    ? `BÀN ${String(seat.tableNo).padStart(2, '0')} · GHẾ ${seat.seatNo}`
    : '';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không tải được ảnh ${src}`));
    img.src = src;
  });
}

/** Ảnh chân dung lỗi thì vẫn ra thiệp, dùng chữ cái đầu của tên. */
async function loadPortrait(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  // Qua proxy cùng tên miền thì canvas mới xuất được ảnh.
  const src = /^https?:\/\//i.test(url)
    ? `/api/proxy-image?url=${encodeURIComponent(url)}`
    : url;
  return loadImage(src).catch(() => null);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? 'A').slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  family: string,
  maxSize: number,
  minSize: number,
  maxWidth: number,
): void {
  for (let size = maxSize; size >= minSize; size--) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return;
  }
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  spacing: number,
): number {
  const chars = Array.from(text);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total =
    widths.reduce((sum, width) => sum + width, 0) +
    spacing * (chars.length - 1);
  let x = CX - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((char, i) => {
    ctx.fillText(char, x, y);
    x += widths[i] + spacing;
  });
  ctx.textAlign = 'center';
  return total;
}

function linearGradient(
  ctx: CanvasRenderingContext2D,
  from: [number, number],
  to: [number, number],
  stops: Array<[number, string]>,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(...from, ...to);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  return gradient;
}

const GOLD_STOPS: Array<[number, string]> = [
  [0, '#FFF3C0'],
  [0.3, '#F3C44C'],
  [0.55, '#B87509'],
  [0.78, '#F8D878'],
  [1, '#A8690A'],
];

/** Đĩa vàng ánh kim làm viền cho ảnh chân dung và huy hiệu. */
function drawGoldDisc(
  ctx: CanvasRenderingContext2D,
  y: number,
  radius: number,
  shadowBlur: number,
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(120, 72, 4, 0.5)';
  ctx.shadowBlur = shadowBlur;
  ctx.shadowOffsetY = shadowBlur / 3;
  ctx.fillStyle = linearGradient(
    ctx,
    [CX - radius, y - radius],
    [CX + radius, y + radius],
    GOLD_STOPS,
  );
  ctx.beginPath();
  ctx.arc(CX, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPortrait(
  ctx: CanvasRenderingContext2D,
  fullName: string,
  photo: HTMLImageElement | null,
  sans: string,
): void {
  const { y, radius } = PORTRAIT;
  drawGoldDisc(ctx, y, radius, 26);
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.arc(CX, y, radius - 8, 0, Math.PI * 2);
  ctx.fill();

  const inner = radius - 12;
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, y, inner, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = NAVY;
  ctx.fillRect(CX - inner, y - inner, inner * 2, inner * 2);
  if (photo) {
    const scale =
      (inner * 2) / Math.min(photo.naturalWidth, photo.naturalHeight);
    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;
    // Ảnh dọc: nghiêng về phía trên để giữ trọn khuôn mặt.
    ctx.drawImage(
      photo,
      CX - width / 2,
      y - inner - (height - inner * 2) * 0.2,
      width,
      height,
    );
  } else {
    ctx.fillStyle = '#FFE499';
    ctx.font = `700 88px ${sans}`;
    ctx.fillText(getInitials(fullName), CX, y - 8);
  }
  ctx.restore();
}

/** Huy hiệu 7 năm gắn dưới ảnh, ngay chỗ hai cành nguyệt quế giao nhau. */
function drawSevenMedal(
  ctx: CanvasRenderingContext2D,
  seven: HTMLImageElement,
): void {
  const { y, radius } = MEDAL;
  drawGoldDisc(ctx, y, radius, 16);
  const navy = ctx.createRadialGradient(CX, y - 14, 4, CX, y, radius);
  navy.addColorStop(0, '#1D4391');
  navy.addColorStop(1, '#06122F');
  ctx.fillStyle = navy;
  ctx.beginPath();
  ctx.arc(CX, y, radius - 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 228, 153, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(CX, y, radius - 10, 0, Math.PI * 2);
  ctx.stroke();

  const height = 62;
  const width = (height * seven.naturalWidth) / seven.naturalHeight;
  ctx.drawImage(seven, CX - width / 2, y - height / 2 + 1, width, height);
}

function drawRowBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  fill: string | CanvasGradient,
): void {
  ctx.beginPath();
  ctx.roundRect(x, ROW.y, width, ROW.height, ROW.radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 231, 155, 0.6)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = linearGradient(
    ctx,
    [x, 0],
    [x + width, 0],
    [
      [0, '#DDA646'],
      [0.5, '#E9C673'],
      [1, '#DDA646'],
    ],
  );
  ctx.lineWidth = 2.8;
  ctx.stroke();
}

function drawContactBox(
  ctx: CanvasRenderingContext2D,
  width: number,
  { icon, value, note }: CardContact,
  sans: string,
): void {
  const middle = ROW.y + ROW.height / 2;
  drawRowBox(ctx, ROW.x, width, 'rgba(255, 252, 243, 0.8)');

  const iconSize = 62;
  ctx.save();
  ctx.translate(ROW_ICON_X - iconSize / 2, middle - iconSize / 2);
  ctx.scale(iconSize / 24, iconSize / 24);
  ctx.strokeStyle = '#000E2F';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  icon.forEach((path) => ctx.stroke(new Path2D(path)));
  ctx.restore();

  ctx.fillStyle = linearGradient(
    ctx,
    [0, ROW.y + 18],
    [0, ROW.y + ROW.height - 18],
    [
      [0, '#E8AD2F'],
      [0.45, '#FBDB68'],
      [1, '#CB851C'],
    ],
  );
  ctx.beginPath();
  ctx.roundRect(ROW_DIVIDER_X - 2, ROW.y + 18, 4, ROW.height - 36, 2);
  ctx.fill();

  const maxWidth = ROW.x + width - ROW_TEXT_X - 22;
  ctx.textAlign = 'left';
  ctx.fillStyle = NAVY;
  fitFont(ctx, value, 700, sans, note ? 43 : 48, 30, maxWidth);
  ctx.fillText(value, ROW_TEXT_X, note ? middle - 14 : middle + 2, maxWidth);
  if (note) {
    ctx.fillStyle = BRONZE;
    fitFont(ctx, note, 600, sans, 25, 18, maxWidth);
    ctx.fillText(note, ROW_TEXT_X, middle + 27, maxWidth);
  }
  ctx.textAlign = 'center';
}

function drawSeatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  label: string,
  sans: string,
): void {
  drawRowBox(
    ctx,
    x,
    width,
    linearGradient(
      ctx,
      [x, 0],
      [x + width, 0],
      [
        [0, '#C88B1E'],
        [0.5, '#FFF0B3'],
        [1, '#C88B1E'],
      ],
    ),
  );
  ctx.fillStyle = NAVY;
  fitFont(ctx, label, 700, sans, 50, 34, width - 56);
  ctx.fillText(label, x + width / 2, ROW.y + ROW.height / 2 + 2, width - 56);
}

/** Hàng SĐT và bàn ghế; chỉ có một trong hai thì ô đó chiếm cả hàng. */
function drawInfoRow(
  ctx: CanvasRenderingContext2D,
  contact: CardContact | null,
  seatLabel: string,
  sans: string,
): void {
  const half = (ROW.width - ROW.gap) / 2;
  if (contact) {
    drawContactBox(ctx, seatLabel ? half : ROW.width, contact, sans);
  }
  if (seatLabel) {
    drawSeatBox(
      ctx,
      contact ? ROW.x + half + ROW.gap : ROW.x,
      contact ? half : ROW.width,
      seatLabel,
      sans,
    );
  }
}

/** Vạch vàng mờ dần ra hai phía, đối xứng qua giữa thiệp. */
function drawSideLines(
  ctx: CanvasRenderingContext2D,
  y: number,
  gap: number,
  length: number,
  thickness: number,
  outer: string,
  inner: string,
): void {
  for (const side of [-1, 1]) {
    const near = CX + side * gap;
    const far = near + side * length;
    ctx.fillStyle = linearGradient(
      ctx,
      [far, y],
      [near, y],
      [
        [0, outer],
        [1, inner],
      ],
    );
    ctx.fillRect(Math.min(near, far), y - thickness / 2, length, thickness);
  }
}

/**
 * Chữ viết tay vươn cao thấp tùy tên (V, Q, dấu tiếng Việt), nên căn theo nét vẽ
 * thật để không chạm danh xưng phía trên và hình thoi phía dưới.
 */
function drawGuestName(
  ctx: CanvasRenderingContext2D,
  name: string,
  script: string,
): void {
  const { top, bottom, maxWidth } = NAME_AREA;
  ctx.textBaseline = 'alphabetic';
  const measure = (size: number) => {
    ctx.font = `400 ${size}px ${script}`;
    const box = ctx.measureText(name);
    return {
      width: box.width,
      ascent: box.actualBoundingBoxAscent,
      descent: box.actualBoundingBoxDescent,
    };
  };

  let size = 92;
  let box = measure(size);
  while (
    size > 50 &&
    (box.width > maxWidth || box.ascent + box.descent > bottom - top)
  ) {
    size -= 1;
    box = measure(size);
  }
  // Tên dài hơn cả cỡ nhỏ nhất thì ép ngang, không để tràn viền thiệp.
  ctx.fillText(
    name,
    CX,
    (top + bottom + box.ascent - box.descent) / 2,
    maxWidth,
  );
  ctx.textBaseline = 'middle';
}

function drawInvitationText(
  ctx: CanvasRenderingContext2D,
  content: CardContent,
  { sans, script }: GalaCardFonts,
): void {
  ctx.fillStyle = NAVY;
  ctx.font = `700 26px ${sans}`;
  const titleWidth = drawTrackedText(ctx, 'TRÂN TRỌNG KÍNH MỜI', 898, 4);
  drawSideLines(
    ctx,
    898,
    titleWidth / 2 + 28,
    148,
    2.6,
    'rgba(217, 155, 38, 0.15)',
    'rgba(200, 139, 30, 0.92)',
  );

  ctx.fillStyle = NAVY;
  ctx.font = `700 26px ${sans}`;
  drawTrackedText(ctx, getGalaHonorific(content.gender).toUpperCase(), 934, 4);

  drawGuestName(ctx, content.fullName, script);

  drawSideLines(
    ctx,
    1068,
    22,
    358,
    2.2,
    'rgba(217, 155, 38, 0.08)',
    'rgba(217, 155, 38, 0.85)',
  );
  ctx.fillStyle = '#D99B26';
  ctx.beginPath();
  ctx.moveTo(CX, 1058);
  ctx.lineTo(CX + 10, 1068);
  ctx.lineTo(CX, 1078);
  ctx.lineTo(CX - 10, 1068);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#182848';
  ctx.font = `600 32px ${sans}`;
  ctx.fillText('Khách mời đặc biệt của toàn thể', CX, 1105);
  ctx.fillText(
    'Ban phụng sự Liên minh ACTA đến tham dự chương trình',
    CX,
    1145,
  );
}

/** Vẽ thiệp và trả về ảnh PNG. Ném lỗi nếu thiếu nền hoặc trình duyệt không vẽ được. */
export async function renderGalaInvitationCard(
  invitation: CardContent,
  fonts: GalaCardFonts,
): Promise<Blob> {
  const contact = getCardContact(invitation);
  const seatLabel = getCardSeatLabel(invitation);
  // Nạp đúng bộ chữ tiếng Việt trước, nếu không canvas vẽ bằng phông thay thế.
  const sansText = `TRÂN TRỌNG KÍNH MỜI ÔNG/BÀ Khách mời đặc biệt của toàn thể Ban phụng sự Liên minh đến tham dự chương trình ${contact?.value ?? ''} ${contact?.note ?? ''} ${seatLabel}`;
  const [background, seven, photo] = await Promise.all([
    loadImage(GALA_CARD_BACKGROUND),
    loadImage(`${GALA_ART}/so-7.webp`),
    loadPortrait(invitation.seat?.photoUrl || ''),
    Promise.allSettled([
      document.fonts.load(`700 47px ${fonts.sans}`, sansText),
      document.fonts.load(`600 32px ${fonts.sans}`, sansText),
      document.fonts.load(`400 90px ${fonts.script}`, invitation.fullName),
    ]),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = GALA_CARD_WIDTH;
  canvas.height = GALA_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ vẽ thiệp.');

  ctx.imageSmoothingQuality = 'high';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.drawImage(background, 0, 0, GALA_CARD_WIDTH, GALA_CARD_HEIGHT);
  drawPortrait(ctx, invitation.fullName, photo, fonts.sans);
  drawSevenMedal(ctx, seven);
  drawInvitationText(ctx, invitation, fonts);
  drawInfoRow(ctx, contact, seatLabel, fonts.sans);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Không xuất được ảnh thiệp.')),
      'image/png',
    );
  });
}
