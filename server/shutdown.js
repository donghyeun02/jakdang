// Service shutdown: from SHUTDOWN_AT (an ISO date/time) the relay refuses sign-ins.
// Before then, every app that signs in gets a notice as a chat line, which every app
// version can show. Apps from v0.1.7 stop reconnecting when closed with SHUTDOWN_CODE.

const SHUTDOWN_CODE = 4003;
// A valid 6-character sender code, so older apps accept the notice line.
const NOTICE_FROM = 'JAKDNG';
const NOTICE_NAME = '작당모의';
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** "12월 6일(토)" in Korean time. */
function kstDay(ms) {
  const d = new Date(ms + KST_OFFSET_MS);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEKDAYS[d.getUTCDay()]})`;
}

function shutdownNotice(endsAt) {
  return `📢 작당모의는 개인 포트폴리오로 만든 서비스라 ${kstDay(endsAt)}에 종료해요. 함께해 주셔서 고마워요!`;
}

const ENDED_NOTICE = '📢 작당모의 서비스가 종료됐어요. 함께해 주셔서 고마웠어요! 앱은 지우셔도 돼요.';

/** Reads SHUTDOWN_AT; returns ms or null (unset or not a date). */
function parseShutdownAt(value) {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

module.exports = { SHUTDOWN_CODE, NOTICE_FROM, NOTICE_NAME, ENDED_NOTICE, shutdownNotice, parseShutdownAt };
