-- Run as a database operator on a staging database after applying the migrations.
-- Fixtures and all effects are rolled back.
begin;
insert into auth.users (id)
values ('00000000-0000-4000-8000-000000000701'), ('00000000-0000-4000-8000-000000000702');
insert into public.mall_admins (user_id) values ('00000000-0000-4000-8000-000000000701');
insert into public.categories (id,name,published) values ('98760001','Fulfillment test',true);
insert into public.products (id,category_id,name,price,points,stock,image,published)
  values ('__fulfillment_test__','98760001','Test item',50000,100,2,'/test',true);

do $$
declare
  v_admin uuid := '00000000-0000-4000-8000-000000000701';
  v_member uuid := '00000000-0000-4000-8000-000000000702';
  v_order uuid := '00000000-0000-4000-8000-000000000703';
  v_other uuid := '00000000-0000-4000-8000-000000000704';
  v_option bigint;
  v_items jsonb;
begin
  insert into public.product_options (product_id,name,price,stock)
    values ('__fulfillment_test__','Option',50000,1) returning id into v_option;
  v_items := jsonb_build_array(jsonb_build_object('productId','__fulfillment_test__','optionId',v_option,'quantity',1));
  perform set_config('request.jwt.claim.sub',v_member::text,true);
  perform public.create_mall_test_order(v_order,null,v_items);
  perform public.create_mall_test_order(v_other,null,v_items);
  perform public.pay_mall_test_order(v_order,null,'success');
  perform public.pay_mall_test_order(v_other,null,'success');
  if (select stock from public.product_options where id=v_option) <> 1 then raise exception 'Mock payment changed stock'; end if;
  begin
    perform public.manage_mall_fulfillment(v_order,'approve');
    raise exception 'Customer approved fulfillment';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',v_admin::text,true);
  perform public.manage_mall_fulfillment(v_order,'approve');
  perform public.manage_mall_fulfillment(v_order,'approve');
  if (select stock from public.product_options where id=v_option) <> 0 then raise exception 'Approval did not deduct one unit'; end if;
  begin
    perform public.manage_mall_fulfillment(v_other,'approve');
    raise exception 'Oversold the same option';
  exception when invalid_parameter_value then null;
  end;
  perform public.manage_mall_fulfillment(v_order,'cancel');
  perform public.manage_mall_fulfillment(v_order,'cancel');
  if (select stock from public.product_options where id=v_option) <> 1 then raise exception 'Cancellation did not restore one unit'; end if;
  perform public.manage_mall_fulfillment(v_other,'approve');
  perform public.ship_mall_test_order(v_other,'preparing',null,null);
  begin
    perform public.ship_mall_test_order(v_other,'shipped','CJ대한통운','TEST-1234');
    raise exception 'Accepted a test waybill for real fulfillment';
  exception when invalid_parameter_value then null;
  end;
  perform public.ship_mall_test_order(v_other,'shipped','CJ대한통운','123456789012');
  perform public.ship_mall_test_order(v_other,'delivered',null,null);
  perform public.ship_mall_test_order(v_other,'delivered',null,null);
  if (select points from public.member_profiles where id=v_member) <> 100 then raise exception 'Expected one points award'; end if;
  if (select count(*) from public.member_changes where member_id=v_member) <> 1 then raise exception 'Expected one ledger entry'; end if;
end;
$$;
rollback;
