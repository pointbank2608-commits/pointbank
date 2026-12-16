drop function public.hw_assignment_summary(uuid);
alter function public.hw_summary_before_calendar(uuid) rename to hw_assignment_summary;
grant execute on function public.hw_assignment_summary(uuid) to authenticated;
