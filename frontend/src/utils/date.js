import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

export function formatDate(date, format = 'YYYY-MM-DD HH:mm') {
  if (!date) return '-';
  return dayjs(date).format(format);
}

export function formatDateShort(date) {
  if (!date) return '-';
  return dayjs(date).format('MM-DD HH:mm');
}

export function formatDateChat(date) {
  if (!date) return '';
  return dayjs(date).format('M月D日 HH:mm');
}

export function formatDateOnly(date) {
  if (!date) return '-';
  return dayjs(date).format('YYYY-MM-DD');
}

export function fromNow(date) {
  if (!date) return '-';
  return dayjs(date).fromNow();
}

export function formatDuration(minutes) {
  if (!minutes && minutes !== 0) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) {
    return `${h}小时${m > 0 ? `${m}分钟` : ''}`;
  }
  return `${m}分钟`;
}

export function formatSeconds(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function getRemainingTime(endTime) {
  const end = dayjs(endTime);
  const now = dayjs();
  const diff = end.diff(now, 'second');
  return Math.max(0, diff);
}
