import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {L} from '@/components/Locale';

export default function About() {
  return (
    <div data-page="about">
<section className="sec pg"><div className="w two"><div><h1><L text={"পরিচিতি"}/></h1>
<p><L text={"আত্-তাইসির হিফজ মাদ্রাসা ২০২৪ সালে আশুলিয়ায় প্রতিষ্ঠিত। নুরানী তালিমুল কুরআন চট্টগ্রাম বোর্ডের অধীনে এখানে নূরানী, নাজেরা ও হিফজ বিভাগে পাঠদান করা হয়।"}/></p>
<p><L text={"জেনারেল বিভাগে শিশু শ্রেণী থেকে ৫ম শ্রেণী পর্যন্ত বাংলা, ইংরেজি ও গণিতসহ প্রয়োজনীয় বিষয় পড়ানো হয়।"}/></p>
</div>
<div className="card"><div className="fact"><span><L text={"পরিচালনা"}/></span><b><L text={"নুরানী তালিমুল কুরআন চট্টগ্রাম বোর্ড"}/></b></div><div className="fact"><span><L text={"প্রতিষ্ঠা"}/></span><b><L text={"২০২৪"}/></b></div><div className="fact"><span><L text={"শাখা"}/></span><b><L text={"বালক ও বালিকা"}/></b></div><div className="fact"><span><L text={"সুবিধা"}/></span><b><L text={"আবাসিক, অনাবাসিক, ডে-কেয়ার"}/></b></div><div className="fact"><span><L text={"নিরাপত্তা"}/></span><b><L text={"সিসি ক্যামেরা দ্বারা নিয়ন্ত্রিত"}/></b></div><div className="fact"><span><L text={"ঠিকানা"}/></span><b><L text={"কবিরপুর রোড, পাগলাবাজার, সিটি মার্কেট, আশুলিয়া, ঢাকা"}/></b></div></div></div><div className="w public-next"><NextLink href="/departments"><Copy bn="বিভাগসমূহ দেখুন" en="Explore departments"/> →</NextLink></div></section>
</div>
  );
}
