import { useEditorialContent, safeCopyUrl } from '../page-copy';
import type { definition } from '../copy/accepted-account';
import type { Value } from '../fields';
import { researchQuestionDeadline } from '../../schedule-details';

export default function ParticipantHelp() {
  const {
    participantQuestions, whereDoIFindMyResearch: resources, researchDocumentAccess: folder, howDoIChooseTopicTools: topic,
    whatDoISubmitWhen: checkpoints, whatDoIPresentBring: presenting, willThereBeFoodCanI: food, canIChangeBetweenOnlinePerson: attendance,
  } = useEditorialContent<{ participantHelp: Value<typeof definition> }>('account').participantHelp;
  return <>
    <section className="section" aria-labelledby="participant-help-title">
      <div className="shell reading">
        <h2 id="participant-help-title">{participantQuestions.participantQuestions}</h2>
        <details className="disclosure" id="finding-resources">
          <summary>{resources.whereDoIFindMyResearch}</summary>
          <p>
            {resources.openFolderAboveMaterialsSharedWith + " "}
            <a href={safeCopyUrl(resources.hrefEmailSupport)}>{resources.emailSupport}</a>
            {" " + resources.regularOfficeHours}
          </p>
          <p>
            Visit the <a href={safeCopyUrl(resources.hrefDatasetLibrary)}>{resources.datasetLibrary}</a>
            {" " + resources.freeDatasetsStepByStepTool}
          </p>
        </details>
        <details className="disclosure" id="research-folder">
          <summary>{folder.question}</summary>
          <p>{folder.instructions}</p>
          <p>
            <a href={safeCopyUrl(folder.hrefContactUs)}>{folder.contactUs}</a>
            {" " + folder.help}
          </p>
        </details>
        <details className="disclosure" id="research-help">
          <summary>{topic.howDoIChooseTopicTools}</summary>
          <p>
            {topic.startWithSpecificBiologyQuestionCan + " "}
            <a href={safeCopyUrl(topic.hrefDatasetLibrary)}>{topic.datasetLibrary}</a>
            {" " + topic.pairsDatasets14ResearchFieldsWith + " "}
            <a href={safeCopyUrl(topic.hrefStudentResearch)}>{topic.studentResearch}</a>
            {" " + topic.projectExamplesOr + " "}
            <a href={safeCopyUrl(topic.hrefAskEbsTeam)}>{topic.askEbsTeam}</a>
            {" " + topic.helpNarrowingIdea}
          </p>
        </details>
        <details className="disclosure" id="research-checkpoints">
          <summary>{checkpoints.whatDoISubmitWhen}</summary>
          <p>
            {`Finalize your research question by ${researchQuestionDeadline.shortLabel}. `}
            {checkpoints.checkStudentResearchPageCurrentCheckpoint + " "}
            <a href={safeCopyUrl(checkpoints.hrefStudentResearch)}>{checkpoints.studentResearch}</a>
            {" " + checkpoints.requirements}
          </p>
        </details>
        <details className="disclosure" id="presentation-preparation">
          <summary>{presenting.whatDoIPresentBring}</summary>
          <p>
            {presenting.presentResearchPosterExplainItJudges + " "}
            <a href={safeCopyUrl(presenting.hrefSchedule)}>{presenting.schedule}</a>
            {" " + presenting.eventTimings}
          </p>
        </details>
        <details className="disclosure" id="food-and-guests">
          <summary>{food.willThereBeFoodCanI}</summary>
          <p>
            {food.lunchRefreshmentsAreProvidedRegisteredPerson + " "}
            <a href={safeCopyUrl(food.hrefCheckWithEbs)}>{food.checkWithEbs}</a>
            {" " + food.beforeMakingGuestPlans}
          </p>
        </details>
        <details className="disclosure" id="attendance-changes">
          <summary>{attendance.canIChangeBetweenOnlinePerson}</summary>
          <p>
            <a href={safeCopyUrl(attendance.hrefContactEbs)}>{attendance.contactEbs}</a>
            {" " + attendance.asSoonAsPlansChangeSwitching}
          </p>
        </details>
      </div>
    </section>
  </>;
}
