import { classifyMediaUrl } from '../media';

export default function NativeMedia({ url, lowUrl, title, dataSaver }: {
  url: string;
  lowUrl?: string | null;
  title: string;
  dataSaver: boolean;
}) {
  const source = classifyMediaUrl(dataSaver && lowUrl ? lowUrl : url);

  return (
    <section className="native-media" aria-label={`${title} media`}>
      {source.kind === 'youtube' ? (
        dataSaver ? (
          <a className="btn ghost native-media-load" href={source.sourceUrl} target="_blank" rel="noreferrer">
            Load video only when ready (data saver)
          </a>
        ) : (
          <div className="native-media-frame">
            <iframe
              src={source.embedUrl}
              title={title}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )
      ) : source.kind === 'direct' ? (
        <video controls preload={dataSaver ? 'none' : 'metadata'} playsInline src={source.sourceUrl}>
          Your browser cannot play this video.
        </video>
      ) : (
        <a className="btn ghost native-media-load" href={source.sourceUrl} target="_blank" rel="noreferrer">
          Open approved source
        </a>
      )}
      <p className="native-media-attribution">
        Source provided by the lesson author. GramShiksha does not copy or rehost this media.
      </p>
    </section>
  );
}
