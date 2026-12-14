import {L} from '@/components/Locale';

export default function DirectorCard() {
  return (
    <article className="card director-card">
      <p><L text="প্রতিষ্ঠাতা ও পরিচালক"/></p>
      <h3><L text="হাফেজ মোঃ আব্বাস দেওয়ান"/></h3>
      <a href="tel:01766522844"><L text="ফোন: ০১৭৬৬৫২২৮৪৪"/></a>
    </article>
  );
}
