import {L} from '@/components/Locale';

export default function DirectorCard() {
  return (
    <div className="card"><div className="dir"><div className="av" aria-hidden="true"><L text={"ছবি"}/></div><div><div style={{"color": "var(--m)"}}><L text={"প্রতিষ্ঠাতা ও পরিচালক"}/></div><b style={{"fontSize": "1.25rem"}}><L text={"হাফেজ মোঃ আব্বাস দেওয়ান"}/></b></div></div><p style={{"margin": "1rem 0 0", "color": "var(--m)"}}><L text={"ফোন: ০১৭৬৬৫২২৮৪৪"}/></p></div>
  );
}
