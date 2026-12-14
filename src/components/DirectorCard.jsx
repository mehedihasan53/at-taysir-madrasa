import {L} from '@/components/Locale';

export default function DirectorCard({standalone=false}) {
  const Title=standalone?"h2":"h3";
  return (
    <article className="card director-card">
      <p><L text="প্রতিষ্ঠাতা ও পরিচালক"/></p>
      <Title><L text="হাফেজ মোঃ আব্বাস দেওয়ান"/></Title>
      <a href="tel:01766522844"><L text="ফোন: ০১৭৬৬৫২২৮৪৪"/></a>
    </article>
  );
}
