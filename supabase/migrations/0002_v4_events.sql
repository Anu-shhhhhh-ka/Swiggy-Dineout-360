-- Dineout 360 v4: events for organiser mode, Split Smart and private budgets.
-- Apply after 0001_research.sql (Supabase SQL editor, or `supabase db push`).
-- Privacy: these events carry booleans/counts/mode names only. The CHECK below rejects any props key
-- that could hold a budget, amount, payment or contact detail, so a client bug can't store one.

alter table research.events drop constraint if exists event_name_allowed;
alter table research.events add constraint event_name_allowed check (event_name in (
  'prototype_opened','research_consent_granted','test_started','test_abandoned',
  'ai_assistant_opened','ai_query_submitted','restaurant_recommended','restaurant_selected',
  'group_created','group_vote_submitted','budget_guard_viewed','budget_warning_shown',
  'reservation_started','demo_reservation_confirmed','ride_comparison_viewed','ride_option_selected',
  'menu_opened','menu_item_added','preorder_submitted','restaurant_preorder_accepted',
  'eta_delay_simulated','kitchen_schedule_updated','journey_completed','feedback_submitted','app_error',
  'organiser_mode_selected','collaborative_mode_selected','guest_added','dish_allocation_changed',
  'split_mode_selected','bill_split_viewed','private_budget_guard_enabled','budget_warning_displayed',
  'payment_summary_shared'));

alter table research.events drop constraint if exists props_no_money;
alter table research.events add constraint props_no_money check (not (props ?| array[
  'budget','limit','target','amount','estimate','gap','total','paid','owed','upi','phone','email','name']));

-- Feedback: Split Smart becomes a selectable "most valuable feature".
alter table research.feedback drop constraint if exists feedback_valued_feature_check;
alter table research.feedback add constraint feedback_valued_feature_check check (valued_feature in
  ('ai_discovery','group_planning','all_in_budget','ride_comparison','meal_preorder','eta_kitchen','split_smart'));
