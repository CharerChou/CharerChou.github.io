import { ZH_MONTHS } from './config';

const TZ_OFFSET_MS = 8 * 60 * 60 * 1000; // Asia/Shanghai（无夏令时）

export interface DateParts {
  y: number;
  m: number;
  d: number;
  hh: number;
  mm: number;
  ss: number;
}

/** 按 Asia/Shanghai 时区取年月日时分秒 */
export function parts(d: Date): DateParts {
  const t = new Date(d.getTime() + TZ_OFFSET_MS);
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth() + 1,
    d: t.getUTCDate(),
    hh: t.getUTCHours(),
    mm: t.getUTCMinutes(),
    ss: t.getUTCSeconds(),
  };
}

const p2 = (n: number) => String(n).padStart(2, '0');

/**
 * 解析 front matter / 标题里的日期字符串。
 * 无时区的 `YYYY-MM-DD HH:mm:ss` 按 Asia/Shanghai 解释；已是 Date 则原样返回。
 */
export function parseDateValue(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const hh = m[4] ? Number(m[4]) : 0;
    const mi = m[5] ? Number(m[5]) : 0;
    const ss = m[6] ? Number(m[6]) : 0;
    const utc = Date.UTC(y, mo - 1, d, hh, mi, ss) - TZ_OFFSET_MS;
    return new Date(utc);
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function dateXml(d: Date | null | undefined): string {
  if (!d) return '';
  return d.toISOString();
}

/** 类似 moment 的 date(d, config.date_format) */
export function formatDate(d: Date | null | undefined, format = 'YYYY-MM-DD'): string {
  if (!d) return '';
  const { y, m, d: day, hh, mm, ss } = parts(d);
  return format
    .replace(/YYYY/g, String(y))
    .replace(/MMMM/g, ZH_MONTHS[m - 1])
    .replace(/MM/g, p2(m))
    .replace(/M/g, String(m))
    .replace(/DD/g, p2(day))
    .replace(/D/g, String(day))
    .replace(/HH/g, p2(hh))
    .replace(/mm/g, p2(mm))
    .replace(/ss/g, p2(ss));
}

/** 完整日期时间：YYYY-MM-DD HH:mm:ss */
export function fullDate(d: Date | null | undefined): string {
  if (!d) return '';
  const { y, m, d: day, hh, mm, ss } = parts(d);
  return `${y}-${p2(m)}-${p2(day)} ${p2(hh)}:${p2(mm)}:${p2(ss)}`;
}

export function yearOf(d: Date): number {
  return parts(d).y;
}

export function monthOf(d: Date): number {
  return parts(d).m;
}

export function dayOf(d: Date): number {
  return parts(d).d;
}
