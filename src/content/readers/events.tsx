import { useEditorialContent, safeCopyUrl, usePageCopyState } from '../page-copy';
import type { definition } from '../copy/events';
import { eventPosterPath } from '../../access-policy';
import type { Value } from '../fields';

export default function EventsPage() {
  const { pageHeading, spudcellsWithDrKateAdamala: talk } = useEditorialContent<Value<typeof definition>>('events');
  const preview = usePageCopyState()?.preview;
  const poster = talk.srcEbsSpeakerSeriesSpudcellsWith;
  const posterSrc = safeCopyUrl(preview && poster === eventPosterPath ? poster + '?preview=1' : poster, 'image');

  return <div className="page-layout layout-events">
    <section className="page-heading">
      <div className="shell">
        <p className="eyebrow">{pageHeading.acceptedEbsMembers}</p>
        <h1>{pageHeading.title}</h1>
        <p className="lead">{pageHeading.hearDirectlyFromResearchersExploreNew}</p>
      </div>
    </section>
    <section className="section">
      <article className="shell" aria-labelledby="spudcells-title">
        <div className="event-layout">
          <div className="event-copy">
            <p className="eyebrow">{talk.ebsSpeakerSeriesFirstGuestSpeaker}</p>
            <h2 id="spudcells-title">{talk.spudcellsWithDrKateAdamala}</h2>
            <p className="event-speaker">{talk.associateProfessorGeneticsCellBiologyDevelopment}<br />{talk.universityMinnesota}</p>
            <dl className="event-details">
              <div>
                <dt>{talk.when}</dt>
                <dd><time dateTime={talk.datetime20261029t183000}>{talk.thursdayOctober292026630}</time></dd>
              </div>
              <div>
                <dt>{talk.localGathering}</dt>
                <dd>{talk.phelpsScienceCenterRoom307}<br />{talk.phillipsExeterAcademy}</dd>
              </div>
              <div>
                <dt>{talk.speakerFormat}</dt>
                <dd>{talk.drAdamalaJoinsUsVirtually}</dd>
              </div>
            </dl>
            <p>{talk.weAreExcitedWelcomeOurFirst}</p>
            <p>{talk.joinUsHearDirectlyFromResearcher}</p>
            <p className="small">
              {talk.questionsAboutAttending + " "}
              <a href={safeCopyUrl(talk.hrefContactEbsTeam)}>{talk.contactEbsTeam}</a>.
            </p>
          </div>
          <figure className="event-poster">
            <a href={safeCopyUrl(talk.hrefProtectedAssetsEventsKateAdamala)} target="_blank" rel="noopener noreferrer" aria-label="View the Kate Adamala event poster in a new tab">
              <img src={posterSrc} alt={talk.altEbsSpeakerSeriesSpudcellsWith} width={1080} height={1350} />
            </a>
            <figcaption>
              {talk.eventPoster + " "}
              <a href={safeCopyUrl(talk.hrefViewFullSizePosterOpens)} target="_blank" rel="noopener noreferrer">{talk.viewFullSizePoster}<span className="sr-only"> (opens in a new tab)</span></a>
            </figcaption>
          </figure>
        </div>
        <div className="event-followup">
          <section aria-labelledby="speaker-about">
            <h3 id="speaker-about">{talk.aboutKateAdamala}</h3>
            <p>{talk.asPostdoctoralFellowEdBoydenS}</p>
          </section>
          <section aria-labelledby="event-reading">
            <h3 id="event-reading">{talk.readBeforeTalk}</h3>
            <p>{talk.exploreScienceNewsCoverageLinkedResearch}</p>
            <div className="actions">
              <a className="button secondary" href={safeCopyUrl(talk.hrefScienceNewsArticleOpensNew)} target="_blank" rel="noopener noreferrer">{talk.scienceNewsArticle}<span className="sr-only"> (opens in a new tab)</span></a>
              <a className="button secondary" href={safeCopyUrl(talk.hrefBiorxivPreprintVersion1Opens)} target="_blank" rel="noopener noreferrer">{talk.biorxivPreprintVersion1}<span className="sr-only"> (opens in a new tab)</span></a>
            </div>
          </section>
        </div>
      </article>
    </section>
  </div>;
}
