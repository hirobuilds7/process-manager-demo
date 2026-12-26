// 日本語の Excel が「CSV（コンマ区切り）」で書き出したファイルそのまま（Shift_JIS・CRLF・日付は 2027/1/7 の形）
export const EXCEL_SJIS = Uint8Array.from(
  atob(
    'iMSMj5a8LItxkOYskJSXyiyUW4r6LI1IkvaWvCyPhyyLQIpCLI3si8aO0iyXXJLojp6K1CyXXJLok/oNCiKOjoyxg3WDiYNQg2KDZywgj6wiLJOMkLyNSIvGLDEyMCwyMDI3LzEvNyyN3pe/kNiSZiwxLJD5lNVBLJNjkoYsNjAsMjAyNi8xMi8yNA0KIo6OjLGDdYOJg1CDYoNnLCCPrCIsk4yQvI1Ii8YsMTIwLDIwMjcvMS83LJD5lNWJwY1ILDIskPmU1UEsk2OShiwxODAsMjAyNi8xMi8yNQ0K'
  ),
  (c) => c.charCodeAt(0)
);
