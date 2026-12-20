# Grin & Grill Staff Hub

Live staff login: https://reggiegrey36.github.io/grin-and-grill-staff/

GitHub Pages publishes the codex/site-launch branch, /docs folder. Only the login screen and application code are public. Staff must sign in to access the menu, recipes and register.

The owner manages staff logins, prices, recipes, discounts and sales reports. Manage > Staff logins assigns Employee, Food Truck or Supervisor access. Only supervisors and the owner can apply discount buttons; only the owner can create, edit, disable or delete them.

One percentage or fixed-dollar discount applies per order. Percentages round to whole dollars; fixed discounts cannot reduce the charge below zero. Complete sale records the order and discount against the signed-in employee. Clear discards an unfinished order. Historical sales keep original prices, discounts and employee names.

Manage > Menu & recipes has a No recipe needed status for ready-to-sell items.

The owner account is already set up. New employees use their private activation link once to choose a password, then use the normal login page.

No passwords, setup codes, private assets or privileged API keys belong in this repository. The publishable key in config.js is intended for browser use; the configured database enforces access.

Food trucks: the owner and supervisors can add and rename trucks, load or remove stock, record physical counts and review sales, orders, stock movements and discrepancies. Food Truck users see quantities only. All three roles can activate a truck from the dashboard and sell from its stock.

Staff food records the whole order at no charge, deducts stock and has a 45-minute cooldown per login across trucks. It appears separately in truck logs and is excluded from sales revenue. Physical counts preserve differences without overwriting expected stock.

Choose a truck in Food trucks to see only that truck's sales, transactions, stock logs and counts. The owner and supervisors use Assign staff to assign drivers or themselves to one truck. The assignment persists through inactive periods and sign-outs; dashboard activation uses only that assigned truck.

Remove defaults to the full remaining item quantity. Zero-stock items disappear from current stock. Delete truck requires empty stock, clears assignments and preserves its records under Deleted truck records.

Applications: Manage > Application form lets the owner copy a permanent unlisted application link and edit the questions. Applicants do not need staff logins. Management > Applications lets supervisors and the owner review original submissions and cast one changeable Yes/No interview vote each, with totals. Ordinary employees and Food Truck accounts cannot review applications. The actual application link is kept out of this public repository.

Management can mark applications Interview offered or Declined, add an applicant-facing note, and archive or restore applications without losing answers or votes. Decision changes can send a private Discord DM. The review shows delivery history, failures and safe retry controls; archiving alone does not resend. Applicants enter their Discord username and join the linked Discord server. The bot requires an exact human username match before sending a DM, then pins the account ID for future updates. Older applications with numeric IDs still work. The bot token belongs only in Supabase Edge Function Secrets as DISCORD_BOT_TOKEN. No decisions are posted in server channels.

Manage > Application form also lets the owner set a Discord server invite. A Join our Discord button appears on the confirmation screen after a successful application and remains available when the receipt is reloaded. Leaving the invite blank hides the button.

Orders: all active staff can view preparation orders and their recipes. Supervisors and the owner manage a separate saved food catalogue, reuse its foods with different quantities, edit active orders, and mark checked orders complete. Food items can be archived and restored; completed orders keep the recipes used when they were completed. Reopen a completed order to correct it.

The Orders tab badge counts active orders, not item quantities. It refreshes after saves and completion, when the tab is opened, and every 30 seconds while the hub is visible. Staff accounts cannot edit recipes, create orders or complete them. Preparation orders do not charge customers or change register sales or food truck stock.

Open any active or completed order and choose Duplicate order to prepare a new order with its name, notes, food items and quantities already filled in. Adjust the quantities and save; the original order stays intact. Only supervisors and the owner can duplicate. New orders use current saved recipes; archived foods must be restored, replaced or removed first. The active-order badge changes only after the new order is saved.

Repeat previous order opens a picker of named orders with dates. Switch between Completed and Active orders, and use Newer/Older to browse the full history. Choose Use this order to copy it into an editable draft. New orders require a recognisable order name so they can be selected again later.

Giveaways
----------

The owner can create multiple giveaways with a ticket count, dollar price, optional per-person cap and giveaway cost. Any active staff member can choose a giveaway and sell tickets. Use the same contact number and customer name for repeat purchases. Formatting differences like spaces and dashes in the number are ignored. The sale form checks existing tickets and displays the total to charge. After a connection error, use Retry safely in the same form to avoid duplicating a sale.

Only the owner sees the sales ledger, contact numbers, sold and unsold values, and net after the giveaway cost. Giveaway income is kept separate from food register sales. Draw the raffle closes sales and randomly selects one sold ticket. The result is final. Clear giveaway moves the records into the owner archive. Clearing before the draw closes the giveaway without a winner.
