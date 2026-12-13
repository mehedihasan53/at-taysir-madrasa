import {L} from '@/components/Locale';
import {Admission,DepartmentGrid,TeacherGrid,NoticeGrid,GalleryGrid,ContactInfo,HomeSection} from "../components/Sections";
import Logo from "../components/Logo";
import DirectorCard from "../components/DirectorCard";
import Link from 'next/link';

export default function Home() {
  return (
    <div data-page="home">
<section className="hero"><div className="w">
<div><span className="pill"><L text={"ভর্তি চলছে"}/></span><h1><L text={"আত্-তাইসির"}/><br /><L text={"হিফজ মাদ্রাসা"}/></h1>
<p className="ar" lang="ar" dir="rtl" style={{"textAlign": "left"}}>التيسير حفظ مدرسة</p>
<p><L text={"নুরানী তালিমুল কুরআন চট্টগ্রাম বোর্ড কর্তৃক পরিচালিত"}/></p><p><L text={"কবিরপুর রোড, পাগলাবাজার, সিটি মার্কেট, আশুলিয়া, ঢাকা"}/></p>
<ul className="chips"><li><L text={"আবাসিক"}/></li><li><L text={"অনাবাসিক"}/></li><li><L text={"ডে-কেয়ার"}/></li><li><L text={"বালক ও বালিকা শাখা"}/></li><li><L text={"সিসি ক্যামেরা দ্বারা নিয়ন্ত্রিত"}/></li></ul>
<div className="acts"><Link className="btn p" href="/admission"><L text={"ভর্তি তথ্য দেখুন →"}/></Link><a className="btn o" href="tel:01766522844"><L text={"ফোন করুন: ০১৭৬৬৫২২৮৪৪"}/></a></div></div>
<div className="logo"><Logo/></div></div></section>
<section className="stats"><div className="w grid g4">
<div className="card stat"><b><L text={"২০২৪"}/></b><span><L text={"প্রতিষ্ঠা"}/></span></div><div className="card stat"><b><L text={"প্লে – ৫ম"}/></b><span><L text={"জেনারেল বিভাগের ক্লাস"}/></span></div>
<div className="card stat"><b><L text={"বালক ও বালিকা"}/></b><span><L text={"আলাদা শাখা"}/></span></div><div className="card stat"><b><L text={"নুরানী বোর্ড"}/></b><span><L text={"তালিমুল কুরআন, চট্টগ্রাম"}/></span></div></div></section>
<section className="sec"><div className="w two"><div><h2><L text={"আমাদের পরিচিতি"}/></h2>
<p><L text={"আত্-তাইসির হিফজ মাদ্রাসা ২০২৪ সালে আশুলিয়ায় প্রতিষ্ঠিত। নূরানী, নাজেরা ও হিফজ বিভাগে বালক ও বালিকা শাখায় আবাসিক, অনাবাসিক ও ডে-কেয়ার সুবিধা রয়েছে।"}/></p>
<div className="acts"><Link className="btn p" href="/about"><L text={"বিস্তারিত পরিচিতি"}/></Link><Link className="btn" href="/departments" style={{"border": "1.5px solid #0B5345", "color": "var(--g)"}}><L text={"বিভাগসমূহ দেখুন"}/></Link></div></div><DirectorCard /></div></section>
<HomeSection title="ভর্তি" ><Admission/></HomeSection>
<HomeSection title="আমাদের বিভাগসমূহ" to="/departments" alt><DepartmentGrid/></HomeSection>
<HomeSection title="পরিচালক ও শিক্ষকবৃন্দ" to="/teachers"><TeacherGrid/></HomeSection>
<HomeSection title="সর্বশেষ নোটিশ" to="/notices" alt><NoticeGrid limit={3}/></HomeSection>
<HomeSection title="ফটো গ্যালারি" to="/gallery"><GalleryGrid/></HomeSection>
<HomeSection title="যোগাযোগ" to="/contact" alt><ContactInfo/></HomeSection>
</div>
  );
}
