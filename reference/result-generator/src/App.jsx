import { useCallback, useEffect, useRef, useState } from 'react';
import ExamForm from './components/ExamForm.jsx';
import ResultSheet from './components/ResultSheet.jsx';
import {
  DEFAULT_SCHOOL,
  DEFAULT_STUDENT,
  SUBJECTS_BY_CLASS,
} from './data/madrasahData.js';
import { calculateResult, parseMark } from './utils/calculations.js';

function waitForRender() {
  return new Promise((resolve) => window.setTimeout(resolve, 50));
}

export default function App() {
  const [school, setSchool] = useState(DEFAULT_SCHOOL);
  const [student, setStudent] = useState(DEFAULT_STUDENT);
  const [marks, setMarks] = useState({});
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState({ text: '', isError: false });
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfBlob, setPdfBlob] = useState(null);
  const [sheetScale, setSheetScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(0);
  const previewRef = useRef(null);
  const sheetRef = useRef(null);
  const formRef = useRef(null);

  const subjects = SUBJECTS_BY_CLASS[student.className] ?? [];

  const fitSheet = useCallback(() => {
    const sheet = sheetRef.current;
    const preview = previewRef.current;
    if (!sheet || !preview) return;

    const scale = Math.min(1, preview.clientWidth / sheet.offsetWidth);
    setSheetScale(scale);
    setSheetHeight(sheet.offsetHeight * scale);
  }, []);

  useEffect(() => {
    if (!result) return undefined;

    fitSheet();
    const observer = new ResizeObserver(fitSheet);
    if (previewRef.current) observer.observe(previewRef.current);
    if (sheetRef.current) observer.observe(sheetRef.current);
    window.addEventListener('resize', fitSheet);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fitSheet);
    };
  }, [fitSheet, result]);

  function updateMark(subject, field, value) {
    setMarks((current) => ({
      ...current,
      [subject]: { ...current[subject], [field]: value },
    }));
    setPdfBlob(null);
  }

  function handleSchoolChange(update) {
    setSchool(update);
    setPdfBlob(null);
  }

  function handleStudentChange(update) {
    setStudent(update);
    setPdfBlob(null);
  }

  function validateAndCalculate() {
    setMessage({ text: '', isError: false });

    if (!student.name.trim()) {
      setMessage({ text: 'শিক্ষার্থীর নাম লিখুন।', isError: true });
      formRef.current?.querySelector('#student-name')?.focus();
      return null;
    }

    for (const [index, subject] of subjects.entries()) {
      const entered = marks[subject] ?? {};
      const obtained = parseMark(entered.obtained ?? '');
      const maximum = parseMark(entered.maximum ?? '');
      const obtainedInput = formRef.current?.querySelector(`#obtained-${index}`);
      const maximumInput = formRef.current?.querySelector(`#maximum-${index}`);

      if (obtained === null || obtained < 0 || obtained > 100) {
        setMessage({
          text: `${subject}: প্রাপ্ত নম্বর ০ থেকে ১০০ এর মধ্যে দিন।`,
          isError: true,
        });
        obtainedInput?.focus();
        return null;
      }

      if (maximum !== null && (maximum < 0 || maximum > 100 || maximum < obtained)) {
        setMessage({
          text: `${subject}: সর্বোচ্চ নম্বর প্রাপ্ত নম্বরের কম হতে পারে না।`,
          isError: true,
        });
        maximumInput?.focus();
        return null;
      }
    }

    const calculated = calculateResult(subjects, marks);
    setResult(calculated);
    setPdfBlob(null);
    return calculated;
  }

  function handleGenerate() {
    if (!validateAndCalculate()) return;
    window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
  }

  async function handlePrint() {
    if (!validateAndCalculate()) return;
    await waitForRender();
    window.print();
  }

  async function handlePdf() {
    const calculated = validateAndCalculate();
    if (!calculated) return;

    setIsGeneratingPdf(true);
    setMessage({ text: 'পিডিএফ তৈরি হচ্ছে…', isError: false });
    try {
      await waitForRender();
      await document.fonts.ready;
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const canvas = await html2canvas(sheetRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        onclone: (clonedDocument) => {
          const clonedSheet = clonedDocument.getElementById('result-sheet');
          if (clonedSheet) clonedSheet.style.transform = 'none';
        },
      });
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297);
      setPdfBlob(pdf.output('blob'));
      setMessage({ text: 'পিডিএফ তৈরি হয়েছে। এখন ডাউনলোড করুন।', isError: false });
    } catch (error) {
      console.error('PDF generation failed:', error);
      setMessage({
        text: 'পিডিএফ তৈরি করা যায়নি। আবার চেষ্টা করুন বা প্রিন্ট থেকে “Save as PDF” করুন।',
        isError: true,
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  }

  function handleDownload() {
    if (!pdfBlob) return;

    const safeName = student.name.trim().replace(/[\\/:*?"<>|\s]+/g, '-') || 'শিক্ষার্থী';
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `রেজাল্ট-${safeName}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ text: 'ডাউনলোড সম্পন্ন।', isError: false });
  }

  return (
    <main className="app">
      <header className="app-header">
        <h1>মাদ্রাসা স্টুডেন্ট রেজাল্ট শিট মেকার</h1>
        <p>নম্বর দিন, রেজাল্ট কার্ড ও PDF তৈরি করুন</p>
      </header>

      <div ref={formRef}>
        <ExamForm
          school={school}
          student={student}
          marks={marks}
          onSchoolChange={handleSchoolChange}
          onStudentChange={handleStudentChange}
          onMarkChange={updateMark}
        />
      </div>

      <div className="button-grid">
        <button className="primary-button" type="button" onClick={handleGenerate}>
          রেজাল্ট শিট তৈরি করুন
        </button>
        <button type="button" onClick={handlePrint}>
          রেজাল্ট প্রিন্ট করুন
        </button>
        <button
          className="primary-button"
          type="button"
          onClick={handlePdf}
          disabled={isGeneratingPdf}
        >
          {isGeneratingPdf ? 'পিডিএফ তৈরি হচ্ছে…' : 'পিডিএফ জেনারেট করুন'}
        </button>
        {pdfBlob && (
          <button className="download-button" type="button" onClick={handleDownload}>
            পিডিএফ ডাউনলোড করুন
          </button>
        )}
      </div>

      <p className={`status-message${message.isError ? ' error' : ''}`} role="alert" aria-live="polite">
        {message.text}
      </p>

      {result && (
        <div
          className="preview-wrap"
          ref={previewRef}
          style={{ height: `${sheetHeight}px` }}
        >
          <ResultSheet
            ref={sheetRef}
            school={school}
            student={student}
            result={result}
            style={{ transform: `translateX(-50%) scale(${sheetScale})` }}
          />
        </div>
      )}
    </main>
  );
}
