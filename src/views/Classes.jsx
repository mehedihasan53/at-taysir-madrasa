import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {L} from '@/components/Locale';

export default function Classes() {
  return (
    <div data-page="classes">
<section className="sec pg"><div className="w"><h1><L text={"ক্লাস ও বিষয়"}/></h1><p className="sub"><L text={"জেনারেল বিভাগ: প্লে থেকে ৫ম শ্রেণী পর্যন্ত।"}/></p><div className="grid g3"><div className="card"><h2><L text={"প্লে শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, আরবী, কায়দা, হাদিস ও কালেমা, ত্বরিকায় তালিম"}/></p></div><div className="card"><h2><L text={"নার্সারী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, আরবী শিক্ষা ও আমপাড়া, হাদিস ও কালেমা, ত্বরিকায় তালিম"}/></p></div><div className="card"><h2><L text={"১ম শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, সাধারণ জ্ঞান ও ত্বরিকায় তালিম, কুরআন, হাদিস ও কালেমা"}/></p></div><div className="card"><h2><L text={"২য় শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, সাধারণ জ্ঞান ও তরীকায়ে তালিম, কুরআন, হাদিস ও কালেমা"}/></p></div><div className="card"><h2><L text={"৩য় শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, সমাজ বিজ্ঞান, কুরআন ও সাধারণ জ্ঞান, হাদিস ও কালেমা, ত্বরিকায় তালিম"}/></p></div><div className="card"><h2><L text={"৪র্থ শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, সমাজ, ভূগোল ইতিহাস, কুরআন, তরিকায় তালিম ও হাদিস"}/></p></div><div className="card"><h2><L text={"৫ম শ্রেণী"}/></h2><p style={{"margin": ".4rem 0 0", "color": "var(--m)"}}><L text={"বাংলা, ইংরেজি, গণিত, ভূগোল ইতিহাস, কুরআন, হাদিস ও কালেমা, ত্বরিকায় তালিম"}/></p></div></div></div><div className="w public-next"><NextLink href="/admission"><Copy bn="ভর্তি তথ্য" en="Admission information"/> →</NextLink></div></section>
</div>
  );
}
