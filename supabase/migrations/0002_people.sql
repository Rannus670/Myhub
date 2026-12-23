-- Meeskonnaliikmed, kellega saab siduda to-do'sid ja 1:1 märkmeid.
alter table public.items drop constraint items_col_check;
alter table public.items add constraint items_col_check check (col in ('todos', 'kpis', 'notes', 'people'));
