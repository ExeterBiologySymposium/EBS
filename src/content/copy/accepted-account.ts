import { copy, group, url } from '../fields.js';

export const definition = group("account", {
  participantQuestions: group("Participant questions", {
    participantQuestions: copy("Heading · Participant questions", "Participant questions"),
  }),
  whereDoIFindMyResearch: group("Where do I find my research document and support?", {
    whereDoIFindMyResearch: copy("Question · Where do I find my research document and support?", "Where do I find my research document and support?"),
    openFolderAboveMaterialsSharedWith: copy("Text · Research guidance and support", "Your research document guides you through the research process. The EBS team checks progress, suggests refinements, and offers ongoing", {"multiline":true}),
    hrefEmailSupport: url("Link destination · email support", "mailto:exeterbiosymposium@gmail.com", "link"),
    emailSupport: copy("Link text · email support", "email support"),
    regularOfficeHours: copy("Text · Regular office hours", "and regular office hours."),
    hrefDatasetLibrary: url("Link destination · Dataset library", "datasets.html", "link"),
    datasetLibrary: copy("Link text · Dataset library", "Dataset library"),
    freeDatasetsStepByStepTool: copy("Text · Resources contains the latest research materials. Visit Coding…", "for free datasets and step-by-step tool guides."),
  }),
  researchDocumentAccess: group("How do I open my research document?", {
    question: copy("Question", "How do I open my research document?"),
    instructions: copy("Text · Document access", "Once the EBS team assigns your link, choose Open research document above."),
    hrefContactUs: url("Link destination · Contact us", "contact.html", "link"),
    contactUs: copy("Link text · Contact us", "Contact us"),
    help: copy("Text · Getting help", "if your link is missing or Google asks you to request access."),
  }),
  howDoIChooseTopicTools: group("How do I choose a topic and tools?", {
    howDoIChooseTopicTools: copy("Question · How do I choose a topic and tools?", "How do I choose a topic and tools?"),
    startWithSpecificBiologyQuestionCan: copy("Text · Start with a specific biology question you can investigate using…", "Start with a specific biology question you can investigate using public data or published studies. Choose tools that fit the question; coding experience is not required. The"),
    hrefDatasetLibrary: url("Link destination · Dataset library", "datasets.html", "link"),
    datasetLibrary: copy("Link text · Dataset library", "Dataset library"),
    pairsDatasets14ResearchFieldsWith: copy("Text · Start with a specific biology question you can investigate using…", "pairs datasets in 14 research fields with guides to esquisse, Galaxy, iDEP and biblioshiny. See"),
    hrefStudentResearch: url("Link destination · Student research", "researchers.html", "link"),
    studentResearch: copy("Link text · Student research", "Student research"),
    projectExamplesOr: copy("Text · Start with a specific biology question you can investigate using…", "for project examples, or"),
    hrefAskEbsTeam: url("Link destination · ask the EBS team", "contact.html", "link"),
    askEbsTeam: copy("Link text · ask the EBS team", "ask the EBS team"),
    helpNarrowingIdea: copy("Text · Start with a specific biology question you can investigate using…", "for help narrowing your idea."),
  }),
  whatDoISubmitWhen: group("What do I submit, and when?", {
    whatDoISubmitWhen: copy("Question · What do I submit, and when?", "What do I submit, and when?"),
    checkStudentResearchPageCurrentCheckpoint: copy("Text · Check the Student research page for current checkpoint dates and…", "Check the Student research page for current checkpoint dates and submission requirements. All four EBS co-heads review each checkpoint and provide detailed written comments to help you prepare for the next stage. See", {"multiline":true}),
    hrefStudentResearch: url("Link destination · Student research", "researchers.html", "link"),
    studentResearch: copy("Link text · Student research", "Student research"),
    requirements: copy("Text · Check the Student research page for current checkpoint dates and…", "for requirements."),
  }),
  whatDoIPresentBring: group("What do I present and bring?", {
    whatDoIPresentBring: copy("Question · What do I present and bring?", "What do I present and bring?"),
    presentResearchPosterExplainItJudges: copy("Text · Present a research poster and explain it to judges, with about…", "Present a research poster and explain it to judges, with about 15 minutes per visit. EBS prints in-person posters free from your submitted file; bring your adult chaperone and wear business casual clothing. Online presenters need a digital poster, reliable camera, and microphone. See the", {"multiline":true}),
    hrefSchedule: url("Link destination · Schedule", "schedule.html", "link"),
    schedule: copy("Link text · Schedule", "Schedule"),
    eventTimings: copy("Text · Present a research poster and explain it to judges, with about…", "for event timings."),
  }),
  willThereBeFoodCanI: group("Will there be food, and can I bring guests?", {
    willThereBeFoodCanI: copy("Question · Will there be food, and can I bring guests?", "Will there be food, and can I bring guests?"),
    lunchRefreshmentsAreProvidedRegisteredPerson: copy("Text · Lunch and refreshments are provided for registered in-person…", "Lunch and refreshments are provided for registered in-person participants, judges, and staff. Include dietary needs when registering. Guest arrangements are still being planned because space is limited;", {"multiline":true}),
    hrefCheckWithEbs: url("Link destination · check with EBS", "contact.html", "link"),
    checkWithEbs: copy("Link text · check with EBS", "check with EBS"),
    beforeMakingGuestPlans: copy("Text · Lunch and refreshments are provided for registered in-person…", "before making guest plans."),
  }),
  canIChangeBetweenOnlinePerson: group("Can I change between online and in-person attendance?", {
    canIChangeBetweenOnlinePerson: copy("Question · Can I change between online and in-person attendance?", "Can I change between online and in-person attendance?"),
    hrefContactEbs: url("Link destination · Contact EBS", "contact.html", "link"),
    contactEbs: copy("Link text · Contact EBS", "Contact EBS"),
    asSoonAsPlansChangeSwitching: copy("Text · Contact EBS as soon as your plans change. Switching to online is…", "as soon as your plans change. Switching to online is generally straightforward. Switching to in person depends on space, eligibility, and an adult chaperone. International participants may attend online only in 2027.", {"multiline":true}),
  }),
});
