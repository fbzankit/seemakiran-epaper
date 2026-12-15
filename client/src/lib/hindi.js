export const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
export const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
export const HI_DAYS_SHORT = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];

const parts = (s) => s.split('-').map(Number);
export const dayOfWeek = (s) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const hiDay = (s) => HI_DAYS[dayOfWeek(s)];
export const hiDayShort = (s) => HI_DAYS_SHORT[dayOfWeek(s)];
export const hiDayMonth = (s) => { const [, m, d] = parts(s); return `${d} ${HI_MONTHS[m - 1]}`; };
export const hiDate = (s, withDay = false) => { const [y] = parts(s); return (withDay ? hiDay(s) + ', ' : '') + hiDayMonth(s) + ' ' + y; };
export const hiMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return `${HI_MONTHS[m - 1]} ${y}`; };
export const addDays = (s, n) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const humanSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B');
