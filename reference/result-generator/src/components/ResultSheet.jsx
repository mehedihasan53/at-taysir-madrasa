import { forwardRef } from 'react';
import { GRADING_SCALE } from '../data/madrasahData.js';
import { formatBengaliNumber, toBengaliDigits } from '../utils/calculations.js';

const ResultSheet = forwardRef(function ResultSheet({ school, student, result, style }, ref) {
  const display = (value) => value.trim() || '—';

  return (
    <article className="result-sheet" id="result-sheet" ref={ref} style={style}>
      <svg
        className="sheet-border-art"
        viewBox="0 0 210 297"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <rect className="border-outer" x="3.5" y="3.5" width="203" height="290" />
        <rect className="border-inner" x="5.5" y="5.5" width="199" height="286" />
        <g className="border-corner">
          <path d="M7 10.5V9Q7 7 9 7H10.5M7.8 10.2V9Q7.8 7.8 9 7.8H10.2" />
          <path d="M9 8.2L9.8 9L9 9.8L8.2 9Z" />
          <circle cx="9" cy="9" r="0.35" />
        </g>
        <g className="border-corner" transform="translate(210 0) scale(-1 1)">
          <path d="M7 10.5V9Q7 7 9 7H10.5M7.8 10.2V9Q7.8 7.8 9 7.8H10.2" />
          <path d="M9 8.2L9.8 9L9 9.8L8.2 9Z" />
          <circle cx="9" cy="9" r="0.35" />
        </g>
        <g className="border-corner" transform="translate(0 297) scale(1 -1)">
          <path d="M7 10.5V9Q7 7 9 7H10.5M7.8 10.2V9Q7.8 7.8 9 7.8H10.2" />
          <path d="M9 8.2L9.8 9L9 9.8L8.2 9Z" />
          <circle cx="9" cy="9" r="0.35" />
        </g>
        <g className="border-corner" transform="translate(210 297) scale(-1 -1)">
          <path d="M7 10.5V9Q7 7 9 7H10.5M7.8 10.2V9Q7.8 7.8 9 7.8H10.2" />
          <path d="M9 8.2L9.8 9L9 9.8L8.2 9Z" />
          <circle cx="9" cy="9" r="0.35" />
        </g>
      </svg>
      <header className="sheet-header">
        <div className="bismillah" lang="ar" dir="rtl">
          بِسْمِ ٱللّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
        </div>
        <h2>{display(school.name)}</h2>
        <div className="sheet-address">{display(school.address)}</div>
      </header>

      <div className="exam-heading">
        <span>{school.exam}</span>
        <em>একাডেমিক রেজাল্ট কার্ড</em>
      </div>

      <div className="sheet-middle">
        <div className="student-profile">
          <div className="wide">
            <small>শিক্ষার্থীর নাম</small>
            <b>{display(student.name)}</b>
          </div>
          <div>
            <small>পিতার নাম</small>
            <b>{display(student.father)}</b>
          </div>
          <div>
            <small>মাতার নাম</small>
            <b>{display(student.mother)}</b>
          </div>
          <div>
            <small>শ্রেণী</small>
            <b>{student.className}</b>
          </div>
          <div>
            <small>রোল নম্বর</small>
            <b>{display(student.roll)}</b>
          </div>
          <div className="wide">
            <small>শিক্ষাবর্ষ</small>
            <b>{display(student.year)}</b>
          </div>
        </div>

        <table className="sheet-grades">
          <thead>
            <tr>
              <th>নম্বর</th>
              <th>গ্রেড</th>
            </tr>
          </thead>
          <tbody>
            {GRADING_SCALE.map(({ minimum, maximum, grade }) => (
              <tr key={grade}>
                <td>{toBengaliDigits(minimum)}-{toBengaliDigits(maximum)}</td>
                <td>{grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <table className="marks-table">
        <thead>
          <tr>
            <th>বিষয়</th>
            <th>পূর্ণমান</th>
            <th>সর্বোচ্চ নম্বর</th>
            <th>প্রাপ্ত নম্বর</th>
            <th>লেটার গ্রেড</th>
            <th>ফলাফল</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row) => (
            <tr key={row.subject}>
              <td>{row.subject}</td>
              <td>{toBengaliDigits(row.fullMarks)}</td>
              <td>{toBengaliDigits(row.maximum)}</td>
              <td><b>{toBengaliDigits(row.obtained)}</b></td>
              <td className={row.passed ? '' : 'failed'}>{row.grade}</td>
              <td className={row.passed ? '' : 'failed'}>{row.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="result-summary">
        <div>
          <small>সর্বমোট নম্বর</small>
          <b>{formatBengaliNumber(result.totalMarks)} / {toBengaliDigits(result.possibleMarks)}</b>
        </div>
        <div>
          <small>গড় নম্বর</small>
          <b>{formatBengaliNumber(result.averageMarks, 2)}</b>
        </div>
        <div>
          <small>জিপিএ</small>
          <b>{formatBengaliNumber(result.gpa, 2)}</b>
        </div>
        <div>
          <small>সর্বমোট ফলাফল</small>
          <b className={result.passed ? '' : 'failed'}>
            {result.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'}
          </b>
        </div>
      </div>

      <div className="sheet-bottom">
        <section className="merit-position" aria-labelledby="merit-position-title">
          <h3 id="merit-position-title">মেধা স্থান</h3>
          <div className="merit-position-options">
            <div><span className="merit-checkbox" aria-hidden="true" />১ম স্থান <small>(1st)</small></div>
            <div><span className="merit-checkbox" aria-hidden="true" />২য় স্থান <small>(2nd)</small></div>
            <div><span className="merit-checkbox" aria-hidden="true" />৩য় স্থান <small>(3rd)</small></div>
          </div>
        </section>

        <section className="guidance-note">
          <h3>ফলাফল ও ইলম অর্জনে ইসলামী দিকনির্দেশনা</h3>
          <ul className="guidance-rows">
            <li>আর মানুষের জন্য কেবল সেটাই রয়েছে, যার জন্য সে চেষ্টা করে। (সূরা আন-নাজম: ৩৯)</li>
            <li>শুধু দুনিয়াবি নম্বরের মোহ নয়, তোমার প্রতিটি পঠন-পাঠনের মূল লক্ষ্য হওয়া চাই আল্লাহর সন্তুষ্টি অর্জন ও দ্বীনের খেদমত।</li>
            <li>কাঙ্ক্ষিত ফল না পেলে নিরাশ হয়ো না; বরং এটিকে আত্মশুদ্ধি ও আরও শক্তিশালীভাবে ঘুরে দাঁড়ানোর একটি সুযোগ হিসেবে গ্রহণ করো।</li>
            <li>উস্তাদের প্রতি বিনম্র শ্রদ্ধা, অন্তরে তাকওয়া এবং নিয়মিত অধ্যবসায়ই একজন প্রকৃত মাদ্রাসার ছাত্রের সাফল্যের মূল চাবিকাঠি।</li>
          </ul>
        </section>

        <footer className="signatures">
          <div>অভিভাবকের স্বাক্ষর</div>
          <div>শ্রেণী শিক্ষকের স্বাক্ষর</div>
          <div>মুহতামিম / অধ্যক্ষের স্বাক্ষর</div>
        </footer>

        <footer className="sheet-footer-message">
          <div className="footer-item footer-left">
            <div className="footer-quote" lang="ar" dir="rtl">رَبِّ زِدْنِي عِلْمًا</div>
            <div>(হে আমার রব, আমার জ্ঞান বাড়িয়ে দিন)</div>
          </div>
          <div className="footer-item footer-middle">
            <div className="footer-quote" lang="ar" dir="rtl">طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ</div>
            <div>(শিক্ষা অর্জন করা প্রত্যেক মুসলিমের ওপর ফরজ)</div>
          </div>
          <div className="footer-item footer-right">
            <div className="footer-quote" lang="ar" dir="rtl">اللهُمَّ بَارِكْ لَهُ فِي عِلْمِهِ</div>
            <div>(আল্লাহ তাআলা তাঁর ইলমে বরকত দান করুন)</div>
          </div>
        </footer>
      </div>
    </article>
  );
});

export default ResultSheet;
