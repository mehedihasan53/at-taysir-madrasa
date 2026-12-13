import { EXAM_OPTIONS, SUBJECTS_BY_CLASS, GRADING_SCALE } from '../data/madrasahData.js';
import { toBengaliDigits } from '../utils/calculations.js';

function Field({ id, label, className = '', children, ...props }) {
  return (
    <div className={className}>
      <label htmlFor={id}>{label}</label>
      {children ?? <input id={id} name={id} {...props} />}
    </div>
  );
}

export default function ExamForm({
  school,
  student,
  marks,
  onSchoolChange,
  onStudentChange,
  onMarkChange,
}) {
  const subjects = SUBJECTS_BY_CLASS[student.className] ?? [];

  function updateSchool(field, value) {
    onSchoolChange((current) => ({ ...current, [field]: value }));
  }

  function updateStudent(field, value) {
    onStudentChange((current) => ({ ...current, [field]: value }));
  }

  return (
    <>
      <section className="card">
        <h3>মাদ্রাসা ও পরীক্ষার তথ্য</h3>
        <div className="form-grid">
          <Field
            id="school-name"
            className="wide"
            label="মাদ্রাসার নাম"
            value={school.name}
            onChange={(event) => updateSchool('name', event.target.value)}
          />
          <Field
            id="school-address"
            className="wide"
            label="ঠিকানা"
            value={school.address}
            onChange={(event) => updateSchool('address', event.target.value)}
          />
          <Field
            id="exam-name"
            className="wide"
            label="পরীক্ষার নাম"
          >
            <select
              id="exam-name"
              name="exam-name"
              value={school.exam}
              onChange={(event) => updateSchool('exam', event.target.value)}
            >
              {EXAM_OPTIONS.map((exam) => (
                <option key={exam}>{exam}</option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>শিক্ষার্থীর তথ্য</h3>
        <div className="form-grid">
          <Field
            id="student-name"
            className="wide"
            label="শিক্ষার্থীর নাম"
            placeholder="পূর্ণ নাম"
            value={student.name}
            onChange={(event) => updateStudent('name', event.target.value)}
          />
          <Field
            id="father-name"
            label="পিতার নাম"
            value={student.father}
            onChange={(event) => updateStudent('father', event.target.value)}
          />
          <Field
            id="mother-name"
            label="মাতার নাম"
            value={student.mother}
            onChange={(event) => updateStudent('mother', event.target.value)}
          />
          <Field
            id="roll-number"
            label="রোল নম্বর"
            inputMode="numeric"
            value={student.roll}
            onChange={(event) => updateStudent('roll', event.target.value)}
          />
          <Field id="class-name" label="শ্রেণী">
            <select
              id="class-name"
              name="class-name"
              value={student.className}
              onChange={(event) => updateStudent('className', event.target.value)}
            >
              {Object.keys(SUBJECTS_BY_CLASS).map((className) => (
                <option key={className}>{className}</option>
              ))}
            </select>
          </Field>
          <Field
            id="academic-year"
            className="wide"
            label="শিক্ষাবর্ষ"
            value={student.year}
            onChange={(event) => updateStudent('year', event.target.value)}
          />
        </div>
      </section>

      <section className="card">
        <h3>বিষয়ভিত্তিক নম্বর (পূর্ণমান ১০০)</h3>
        <div className="subject-list">
          {subjects.map((subject, index) => (
            <div className="subject-input" key={subject}>
              <b>{subject}</b>
              <div>
                <label htmlFor={`obtained-${index}`}>প্রাপ্ত</label>
                <input
                  id={`obtained-${index}`}
                  name={`obtained-${index}`}
                  inputMode="decimal"
                  placeholder="০"
                  aria-label={`${subject} প্রাপ্ত নম্বর`}
                  value={marks[subject]?.obtained ?? ''}
                  onChange={(event) => onMarkChange(subject, 'obtained', event.target.value)}
                />
              </div>
              <div>
                <label htmlFor={`maximum-${index}`}>সর্বোচ্চ</label>
                <input
                  id={`maximum-${index}`}
                  name={`maximum-${index}`}
                  inputMode="decimal"
                  placeholder="০"
                  aria-label={`${subject} সর্বোচ্চ নম্বর`}
                  value={marks[subject]?.maximum ?? ''}
                  onChange={(event) => onMarkChange(subject, 'maximum', event.target.value)}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>গ্রেড স্কেল</h3>
        <table className="grade-scale">
          <thead>
            <tr>
              <th>নম্বর</th>
              <th>গ্রেড</th>
            </tr>
          </thead>
          <tbody>
            {GRADING_SCALE.map(({ minimum, maximum, grade }) => (
              <tr key={grade}>
                <td>{toBengaliDigits(minimum)} - {toBengaliDigits(maximum)}</td>
                <td>{grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
