export interface ForumNews { /** The number: what's new for you, and a moderator's reports. */ text: string; reports: boolean; /** When its forum was last spoken in. */ news: string | null }
/** What a way to the forum is called while something is new for you. */
export const forumName = ({ text }: ForumNews) => (text ? `Forum, ${text} new for you` : undefined);
export const ForumCount = ({ forum }: { forum: ForumNews }) => forum.text && <span aria-hidden="true" data-badge data-reports={forum.reports ? '' : undefined} className={'count-badge ' + (forum.reports ? 'bg-report! text-white!' : '')}>{forum.text}</span>;
