import { studentRegistrationDeadline } from './schedule-details';

export function RegistrationDeadline() {
  return <p>Student registration closes <time dateTime={studentRegistrationDeadline.date}>{studentRegistrationDeadline.label}</time> at midnight Eastern, at the end of the day.</p>;
}
