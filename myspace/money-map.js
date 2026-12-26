// Only a coarse reminder, with no amount, exact date, name or count.
export function reminderContents(upcoming) {
  return {"next-reminder":{note:upcoming.some(e=>e.kind==="expenses" || e.kind==="subs")?"A scheduled payment is due within 7 days":"No scheduled payments due within 7 days"}};
}
