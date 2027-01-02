// 어디에서 켜졌는지. 휴대폰용 화면은 tools/build_phone.py가 이 표시를 넣어 만든다.
export const PHONE = !!globalThis.document?.querySelector('meta[name="step-place"][content="phone"]');
// 아이폰의 Safari로 연 화면. 홈 화면에 추가한 앱과 기록을 따로 두므로 여기에서는 쓰지 않게 안내한다.
export const LOOSE = PHONE && navigator.standalone === false;
// 설정에 보이는 판. 컴퓨터와 휴대폰이 같은 화면을 쓰는지 견줄 때 본다.
export const EDITION = '2.2';
