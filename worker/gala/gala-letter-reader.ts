import { HttpException } from '../shims/nest-common';

/** Thông tin đọc được trên ảnh thư mời Đại hội. Ô nào không có trên thư thì rỗng. */
export interface GalaLetterReading {
  /** "Ông", "Bà" hoặc "Ông/Bà". */
  honorific: string;
  fullName: string;
  jobTitle: string;
  company: string;
  /** Tên lãnh đạo trong câu "Khách mời đặc biệt của lãnh đạo …". */
  invitedBy: string;
}

export interface GalaLetterReaderEnv {
  OPENAI_API_KEY?: string;
  /** Đổi model đọc thư; mặc định gpt-6-luna (xem DEFAULT_MODEL). */
  OPENAI_LETTER_MODEL?: string;
}

/**
 * Thử ngày 04/12/2026 trên 2 thư thật, mỗi thư 3 lượt, ảnh `detail: high`:
 * gpt-6-luna đúng 6/6 (khoảng 6–9đ/thư); gpt-6.1-terra cũng đúng nhưng đắt gấp
 * ~10 lần (50–90đ/thư). Luna chỉ sai khi chưa dặn chép nguyên văn ("Quí" thành
 * "Quý"), nên INSTRUCTIONS có câu đó. `detail: low` rẻ hơn chút nhưng đọc sai
 * tên ("Thông" thành "Thống"): không dùng.
 */
const DEFAULT_MODEL = 'gpt-6-luna';
const TIMEOUT_MS = 45_000;

const INSTRUCTIONS = `Bạn đọc ảnh thư mời "Đại hội ACTA 2026" và chép lại thông tin người được mời.
- honorific: chữ ngay dưới "TRÂN TRỌNG KÍNH MỜI" như "Ông", "Bà" hoặc "Ông/Bà". Viết hoa chữ đầu, không viết hoa toàn bộ.
- fullName: họ tên người được mời (chữ viết tay/uốn lượn lớn). Chép đúng từng chữ và dấu như trên thư, KHÔNG sửa chính tả hay đổi cách viết (thư ghi "Quí" thì giữ "Quí", không đổi thành "Quý"; "Thuỷ" giữ "Thuỷ"). Viết hoa chữ đầu mỗi tiếng.
- jobTitle và company: dòng nhỏ ngay dưới tên, ví dụ "Giám đốc công ty TNHH ABC" thì jobTitle = "Giám đốc", company = "Công ty TNHH ABC". Không có dòng này thì để rỗng.
- invitedBy: tên người trong câu "Khách mời đặc biệt của lãnh đạo …", chỉ lấy họ tên (bỏ chữ "lãnh đạo" và phần "và Ban phụng sự…"). Không có thì để rỗng.
Áp dụng quy tắc chép nguyên văn này cho mọi ô. Không đoán: chữ nào không đọc chắc chắn thì giữ đúng phần đọc được; không phải thư mời Đại hội ACTA thì để rỗng tất cả.
Không lấy tên người ký thư (Chủ tịch Liên minh ACTA) làm invitedBy.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['honorific', 'fullName', 'jobTitle', 'company', 'invitedBy'],
  properties: {
    honorific: { type: 'string' },
    fullName: { type: 'string' },
    jobTitle: { type: 'string' },
    company: { type: 'string' },
    invitedBy: { type: 'string' },
  },
} as const;

const LIMITS: Record<keyof GalaLetterReading, number> = {
  honorific: 20,
  fullName: 120,
  jobTitle: 80,
  company: 160,
  invitedBy: 160,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Ghép chữ trả lời từ Responses API (output[].content[].text). */
function readOutputText(body: Record<string, unknown>): {
  text: string;
  refused: boolean;
} {
  let text = '';
  let refused = false;
  const output = Array.isArray(body.output) ? body.output : [];
  for (const item of output) {
    if (!isRecord(item) || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (!isRecord(part)) continue;
      if (part.type === 'refusal') refused = true;
      if (part.type === 'output_text' && typeof part.text === 'string') {
        text += part.text;
      }
    }
  }
  return { text: text.trim(), refused };
}

function clean(value: unknown, max: number): string {
  return typeof value === 'string'
    ? value.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
}

/** "công ty TNHH …" thành "Công ty TNHH …"; phần còn lại giữ nguyên. */
function capitalizeFirst(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('vi') + text.slice(1) : text;
}

/** Gửi ảnh thư cho OpenAI và nhận lại các ô đã điền. Không lưu ảnh ở đâu cả. */
export async function readGalaLetter(
  env: GalaLetterReaderEnv,
  image: { buffer: Buffer; mimetype: string },
): Promise<GalaLetterReading> {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw new HttpException(
      'Chưa cài khóa OpenAI (OPENAI_API_KEY) cho web Đại hội nên chưa đọc được thư.',
      503,
    );
  }
  const mime = /^image\/(jpeg|png|webp)$/.test(image.mimetype)
    ? image.mimetype
    : 'image/jpeg';
  const dataUrl = `data:${mime};base64,${image.buffer.toString('base64')}`;

  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_LETTER_MODEL?.trim() || DEFAULT_MODEL,
        store: false,
        instructions: INSTRUCTIONS,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: 'Đọc thư mời này.' },
              { type: 'input_image', image_url: dataUrl, detail: 'high' },
            ],
          },
        ],
        reasoning: { effort: 'low' },
        max_output_tokens: 2_000,
        text: {
          format: {
            type: 'json_schema',
            name: 'gala_letter',
            strict: true,
            schema: SCHEMA,
          },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error: unknown) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    console.warn(`OpenAI đọc thư: ${timedOut ? 'quá giờ' : 'lỗi mạng'}`);
    throw new HttpException(
      timedOut
        ? 'Đọc thư quá lâu. Vui lòng thử lại.'
        : 'Chưa kết nối được dịch vụ đọc thư. Vui lòng thử lại.',
      502,
    );
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok || !isRecord(body)) {
    // Chỉ ghi mã lỗi: câu báo lỗi của OpenAI có thể chứa một phần khóa.
    const code =
      isRecord(body) && isRecord(body.error)
        ? String(body.error.code ?? body.error.type)
        : 'unknown';
    console.warn(`OpenAI đọc thư: HTTP ${res.status} (${code})`);
    throw new HttpException(
      res.status === 401 || res.status === 403
        ? 'Khóa OpenAI không hợp lệ hoặc hết quyền.'
        : res.status === 429
          ? 'Dịch vụ đọc thư đang bận hoặc hết hạn mức. Vui lòng thử lại sau.'
          : 'Dịch vụ đọc thư đang lỗi. Vui lòng thử lại.',
      502,
    );
  }

  const { text, refused } = readOutputText(body);
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (refused || !isRecord(parsed)) {
    throw new HttpException(
      'Chưa đọc được thư này. Vui lòng chụp rõ hơn hoặc điền tay.',
      422,
    );
  }

  const reading = Object.fromEntries(
    (Object.keys(LIMITS) as Array<keyof GalaLetterReading>).map((field) => [
      field,
      clean(parsed[field], LIMITS[field]),
    ]),
  ) as unknown as GalaLetterReading;
  reading.company = capitalizeFirst(reading.company);
  reading.jobTitle = capitalizeFirst(reading.jobTitle);
  if (!reading.fullName && !reading.invitedBy) {
    throw new HttpException(
      'Ảnh này không giống thư mời Đại hội ACTA. Vui lòng chọn đúng ảnh thư.',
      422,
    );
  }
  return reading;
}
