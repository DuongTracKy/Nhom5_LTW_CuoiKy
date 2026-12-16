interface Props { title: string; videoId?: string }

export default function MovieTrailer({ title, videoId }: Props) {
  if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null;
  return <iframe title={'Trailer ' + title} className="movie-trailer" loading="lazy"
    src={'https://www.youtube-nocookie.com/embed/' + videoId}
    referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
}
