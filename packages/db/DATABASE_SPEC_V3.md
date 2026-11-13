# Biometric Mphasis - Database Spec (extracted from Database Design v3)

32 tables, 314 columns, 22 enums. PostgreSQL 15+, Drizzle ORM. Every company table has `organization_id`.

## Enums

### Role  (used in: Users)

- `COMPANY_ADMIN` : Full control of one company (the company admin)
- `HR_ADMIN` : Manages people, rules and reports
- `BRANCH_ADMIN` : Sees and manages one branch only
- `MANAGER` : Head of a department; approves requests
- `EMPLOYEE` : Sees only their own data

### OrganizationStatus  (used in: Organizations)

- `TRIAL` : Free trial with full features until trial_ends_at
- `ACTIVE` : Paid and running
- `SUSPENDED` : Switched off: no logins, no calculation, no alerts. Devices can still send, and punches are kept
- `CANCELLED` : Closed. Data is kept for the retention period, then removed

### EmployeeStatus  (used in: Employees)

- `ACTIVE` : Currently working
- `INACTIVE` : On hold, hidden from new schedules
- `TERMINATED` : Left the company; history is kept

### ConnectionMode  (used in: Devices)

- `PULL` : Your server calls the device by IP (same network or VPN only)
- `PUSH` : The device calls your server (the default for many companies)

### DeviceRole  (used in: Devices)

- `REGISTRATION` : Used to enrol fingers and faces
- `ATTENDANCE` : Used to record punches

### MessageKind  (used in: Messages)

- `PRIVATE` : For one chosen employee
- `PUBLIC` : For many branches, departments or designations

### DeliveryStatus  (used in: Message deliveries)

- `PENDING` : Waiting to be sent
- `SENT` : The device accepted it
- `FAILED` : Could not reach the device

### PeriodType  (used in: Shifts, period items)

- `WEEKLY` : Applies on chosen weeks
- `DAILY` : Applies on chosen days

### AssignTarget  (used in: Schedule assignments)

- `DEPARTMENT` : Shift given to departments
- `GROUP` : Shift given to a group
- `EMPLOYEE` : Shift given to one person

### RuleScope  (used in: Rule sets, rule set)

- `GLOBAL` : The default for everyone departments
- `DEPARTMENT` : For chosen departments
- `GROUP` : For one group
- `EMPLOYEE` : Personal rules for chosen people (beats group, department and Global)

### OvertimeMode  (used in: Rule sets)

- `DISABLED` : No overtime counted
- `APPROVAL` : Counted only after approval
- `AUTO` : Calculated automatically

### MissingCheckoutResult  (used in: Rule sets)

- `INCOMPLETE` : Day is marked incomplete
- `ABSENT` : Day is marked absent

### AlertFrequency  (used in: Rule sets)

- `DAILY` : Send every day
- `WEEKLY` : Send on a chosen weekday
- `MONTHLY` : Send on a chosen day of the month
- `NONE` : Do not send

### PunchState  (used in: Punches, requests)

- `CHECK_IN` : Arrived
- `CHECK_OUT` : Left
- `BREAK_OUT` : Went on break
- `BREAK_IN` : Back from break
- `OT_IN` : Overtime started
- `OT_OUT` : Overtime ended
- `UNKNOWN` : Device did not say

### VerifyMode  (used in: Punches)

- `FINGERPRINT` : Finger scan
- `FACE` : Face scan
- `CARD` : Card tap
- `PASSWORD` : PIN entered
- `OTHER` : Anything else

### PunchSource  (used in: Punches)

- `DEVICE_PULL` : Fetched from the device
- `DEVICE_PUSH` : Sent by the device
- `MANUAL` : Created from an approved manual log

### DayStatus  (used in: Daily attendance)

- `PRESENT` : Worked the day
- `ABSENT` : Did not come
- `HALF_DAY` : Late or early enough to count half
- `LEAVE` : On approved leave
- `HOLIDAY` : Public holiday
- `WEEKEND` : Weekend
- `INCOMPLETE` : Missing check-out

### RequestType  (used in: Requests)

- `MANUAL_LOG` : A punch added by hand
- `LEAVE` : Time off
- `OVERTIME` : Extra hours
- `TRAINING` : Time at training

### RequestStatus  (used in: Requests)

- `PENDING` : Waiting for a decision
- `APPROVED` : Accepted
- `REJECTED` : Refused
- `REVOKED` : Accepted earlier, now cancelled

### RequestAction  (used in: Request history)

- `CREATED` : Request was added
- `AUTO_APPROVED` : Approved automatically on creation
- `APPROVED` : A person approved it
- `REJECTED` : A person rejected it
- `REVOKED` : A person cancelled it

### AlertType  (used in: Alert logs)

- `LATE` : Too many late arrivals
- `EARLY_LEAVE` : Too many early leaves
- `ABSENCE` : Too many absences

### AlertStatus  (used in: Alert logs)

- `PENDING` : Waiting to be sent
- `SENT` : Email sent
- `FAILED` : Email failed

## Tables

### 1. Organization  (`organizations`)
The company (tenant). Every customer company is one row. Every other row in the database belongs to exactly one company.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| name | VARCHAR(200) |  | Company name |
| slug | VARCHAR(63) | UNIQUE | Company web address and company code, for example abc in abc.yoursite.com. Lower-case letters, digits and hyphens |
| status | OrganizationStatus | default TRIAL | Trial, active, suspended or cancelled |
| default_timezone | VARCHAR(64) |  | Time zone copied to each new branch. Chosen when the company is created (no hidden default) |
| plan_code | VARCHAR(50) | optional | Which plan the company is on |
| max_branches | INTEGER | optional | Plan limit. Empty means no limit |
| max_employees | INTEGER | optional | Plan limit for active employees. Empty means no limit |
| max_devices | INTEGER | optional | Plan limit for active devices. Empty means no limit |
| trial_ends_at | TIMESTAMPTZ | optional | When the free trial ends |
| suspended_at | TIMESTAMPTZ | optional | When the company was switched off |
| cancelled_at | TIMESTAMPTZ | optional | When it was cancelled. Data is kept for the retention period, then removed |
| created_by_platform_admin_id | UUID | FK -> PlatformAdmin, optional | Which platform admin created the company |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** PlatformAdmin
- **used by:** every company table (30 tables)
- **company boundary:** Top of the tree. The row itself is the company
- **UNIQUE:** UNIQUE (slug): one web address, one company. Reserved words (www, api, admin, push) are refused by the app
- **CHECK:** CHECK: slug is 3 to 63 characters of a-z, 0-9 and hyphen, and does not start or end with a hyphen
- **CHECK:** CHECK: each plan limit is above 0 when set; SUSPENDED needs suspended_at; CANCELLED needs cancelled_at
- **NOTE:** The company login role can only SELECT here. Status and plan limits are changed by the platform role, never by the company
- **Note:** In the SaaS version this table is the root of everything. A local install is simply a database with one row here.

### 2. Branch  (`branches`)
A physical site or office. A branch also gets its own login (see User).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(150) |  | Branch name |
| timezone | VARCHAR(64) |  | Devices send local time, so each branch keeps its own time zone. Copied from the company when the branch is made (no fixed default) |
| is_active | BOOLEAN | default true | Switch a branch off instead of deleting it |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization
- **used by:** Department, DesignationBranch, Employee, User, Device, MessageTarget, DailyAttendance
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)

### 3. Department  (`departments`)
A team inside one branch, such as Sales. It can have a head (HOD).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| branch_id | UUID | FK -> Branch | Branch the department belongs to |
| name | VARCHAR(150) |  | Department name |
| hod_employee_id | UUID | FK -> Employee, optional | Head of department. Pick it after employees exist |
| is_active | BOOLEAN | default true | Switch off instead of deleting |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Branch, Employee
- **used by:** DesignationDepartment, Employee, MessageTarget, ScheduleAssignment, RuleSetDepartment, DailyAttendance
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (branch_id, name)
- **UNIQUE:** UNIQUE (organization_id, branch_id, id) so Employee and DailyAttendance can check their branch matches
- **LINK:** The head must be an employee of this same department: (organization_id, id, hod_employee_id) to Employee (organization_id, department_id, id). Moving the head to another department is refused until the head is changed
- **LINK:** Same company: every link to Branch, Employee also carries organization_id, so both rows must be in the same company

### 4. Designation  (`designations`)
A job title, such as Manager or Technician. It can be limited to chosen departments and branches.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(150) |  | Designation name |
| is_active | BOOLEAN | default true | Switch off instead of deleting |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization
- **used by:** DesignationDepartment, DesignationBranch, Employee, MessageTarget
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)

### 5. DesignationDepartment  (`designation_departments`)
Link table. Says in which departments a designation may be used.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| designation_id | UUID | PART OF KEY, FK -> Designation | The designation |
| department_id | UUID | PART OF KEY, FK -> Department | A department it may be used in |
| organization_id | UUID | FK -> Organization | Which company |

- **points to:** Designation, Department, Organization
- **used by:** Employee
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **LINK:** Same company: every link to Designation, Department also carries organization_id, so both rows must be in the same company

### 6. DesignationBranch  (`designation_branches`)
Link table. Says in which branches a designation may be used.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| designation_id | UUID | PART OF KEY, FK -> Designation | The designation |
| branch_id | UUID | PART OF KEY, FK -> Branch | A branch it may be used in |
| organization_id | UUID | FK -> Organization | Which company |

- **points to:** Designation, Branch, Organization
- **used by:** Employee
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **LINK:** Same company: every link to Designation, Branch also carries organization_id, so both rows must be in the same company

### 7. Employee  (`employees`)
One person. This is the centre of the whole design: punches, shifts, requests and daily results all point here.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| employee_code | VARCHAR(50) |  | The Employee ID people type in forms |
| device_pin | VARCHAR(20) |  | The number the person enters on the device. Letters and digits only (CHECK); each machine brand may be stricter (ZKTeco: digits) |
| first_name | VARCHAR(100) |  | First name |
| last_name | VARCHAR(100) | optional | Last name |
| email | VARCHAR(200) | optional | Used for alerts |
| phone | VARCHAR(40) | optional | Phone number |
| branch_id | UUID | FK -> Branch | Branch the person works in |
| department_id | UUID | FK -> Department | Department the person works in |
| designation_id | UUID | FK -> Designation, optional | Job title |
| join_date | DATE | optional | First working day |
| end_date | DATE | optional | Last working day. Empty means still working. No absent days are made after it |
| status | EmployeeStatus | default ACTIVE | Active, inactive or terminated |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Branch, Department, Designation, DesignationDepartment, DesignationBranch
- **used by:** Department, EmployeeGroupMember, User, MessageTarget, ScheduleAssignment, AlertLog, Punch, DailyAttendance, Request
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, employee_code)
- **UNIQUE:** UNIQUE (organization_id, device_pin) where status is not TERMINATED, so a PIN can be used again after someone leaves
- **UNIQUE:** UNIQUE (organization_id, department_id, id) so Department can check its head
- **CHECK:** FOREIGN KEY (organization_id, branch_id, department_id) to Department (organization_id, branch_id, id): same company, and the branch must match the department's branch
- **LINK:** A designation must be allowed here: (designation_id, department_id) to DesignationDepartment and (designation_id, branch_id) to DesignationBranch. Skipped when no designation is set. A designation with no links cannot be given to anyone
- **CHECK:** CHECK: end date is not before join date; a TERMINATED person must have an end date
- **LINK:** Same company: every link to Branch, Department, Designation also carries organization_id, so both rows must be in the same company
- **NOTE:** Making an INACTIVE person ACTIVE again counts against max_employees, like adding a new one

### 8. EmployeeGroup  (`employee_groups`)
A custom list of employees. Group rules, group schedules and group reports use it.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(150) |  | Group name |
| description | TEXT | optional | What the group is for |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization
- **used by:** EmployeeGroupMember, ScheduleAssignment, RuleSet
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)

### 9. EmployeeGroupMember  (`employee_group_members`)
Link table. Says which employees are in which group.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| employee_group_id | UUID | PART OF KEY, FK -> EmployeeGroup | The group |
| employee_id | UUID | PART OF KEY, FK -> Employee | A member |
| organization_id | UUID | FK -> Organization | Which company |

- **points to:** EmployeeGroup, Employee, Organization
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **LINK:** Same company: every link to EmployeeGroup, Employee also carries organization_id, so both rows must be in the same company Area B. Login and access In simple words These tables decide who can log in and what they may do. Passwords are never saved as plain text, only as a scrambled value called a hash. The audit log is a diary of important actions, which helps support and handover. v3 adds the platform admin, who sits above all companies and has a separate table and login. Good to know Branch logins are User rows with the BRANCH_ADMIN role and a branch id. A company is found from its web address (abc.yoursite.com) or a company code box, then the person types email or username and password. A platform admin can never be reached from a company login.

### 10. PlatformAdmin  (`platform_admins`)
TABLE. A login for the product owner, who sits above all companies. Creates, suspends and supports companies. It belongs to no company.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| name | VARCHAR(150) |  | Display name |
| email | VARCHAR(200) | UNIQUE | Login email |
| password_hash | VARCHAR(255) |  | Scrambled password. The real password is never stored |
| is_active | BOOLEAN | default true | Switch off to block a login |
| failed_login_count | INTEGER | default 0 | Wrong passwords in a row |
| locked_until | TIMESTAMPTZ | optional | Login is blocked until this time after too many wrong passwords |
| last_login_at | TIMESTAMPTZ | optional | Last successful login |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** nothing (top of the tree)
- **used by:** Organization, Session, AuditLog
- **company boundary:** Platform level. Belongs to no company. The company login role has no access to this table
- **UNIQUE:** UNIQUE (lower(email)): the same email cannot be added twice, whatever the letter case
- **NOTE:** The first platform admin is made by a setup script (not a screen), so a lost password can always be recovered. Two-factor login is advised for this table

### 11. User  (`users`)
A login account inside one company. Branch logins, HR logins and employee logins all live here.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| username | VARCHAR(100) |  | Login name. It may not contain the @ sign, so it can never look like an email |
| password_hash | VARCHAR(255) |  | Scrambled password. The real password is never stored |
| email | VARCHAR(200) | optional | Where the forgot-password mail goes. Can also be used to log in |
| role | Role |  | What the account is allowed to do |
| employee_id | UUID | FK -> Employee, UNIQUE, optional | Links the login to a person (one login per person) |
| branch_id | UUID | FK -> Branch, optional | Set for a branch login. Limits the account to that branch |
| is_active | BOOLEAN | default true | Switch off to block a login |
| failed_login_count | INTEGER | default 0 | Wrong passwords in a row |
| locked_until | TIMESTAMPTZ | optional | Login is blocked until this time after too many wrong passwords |
| password_changed_at | TIMESTAMPTZ | optional | Sessions made before this time stop working |
| last_login_at | TIMESTAMPTZ | optional | Last successful login |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Employee, Branch
- **used by:** Session, PasswordResetToken, AuditLog, Message, ScheduleAssignment, Request, RequestHistory
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, lower(username)) so a login name finds exactly one account, whatever the letter case
- **UNIQUE:** UNIQUE (organization_id, lower(email)) where email is set, so email login finds exactly one account
- **CHECK:** CHECK: a BRANCH_ADMIN must have a branch_id, and only a BRANCH_ADMIN may have one
- **CHECK:** CHECK: a MANAGER or EMPLOYEE login must be linked to an employee
- **CHECK:** CHECK: username has no @ sign
- **LINK:** Same company: every link to Employee, Branch also carries organization_id, so both rows must be in the same company
- **Note:** COMPANY_ADMIN is the company-level admin. No platform role exists in this table. Platform admins live in PlatformAdmin.

### 12. Session  (`sessions`)
One signed-in browser. 'Remember me' makes the session last longer. A session belongs to a company user or to a platform admin.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization, optional | Which company. Empty only for a platform admin session |
| user_id | UUID | FK -> User, optional | Which company user is signed in |
| platform_admin_id | UUID | FK -> PlatformAdmin, optional | Which platform admin is signed in |
| token_hash | VARCHAR(255) | UNIQUE | Scrambled refresh token |
| remember_me | BOOLEAN | default false | True when the person ticked Remember Me |
| expires_at | TIMESTAMPTZ |  | When the session stops working |
| ip_address | VARCHAR(45) | optional | Where it came from |
| user_agent | VARCHAR(255) | optional | Which browser |
| revoked_at | TIMESTAMPTZ | optional | Filled when the person logs out |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, User, PlatformAdmin
- **used by:** nothing
- **company boundary:** Direct for a company user. A platform admin session has no company
- **CHECK:** CHECK: exactly one of user_id and platform_admin_id is filled; organization_id is filled when user_id is
- **CHECK:** CHECK: expires_at is after created_at
- **LINK:** Same company: every link to User also carries organization_id, so both rows must be in the same company
- **Note:** On every request the company of the session must equal the company of the web address. If not, the request is refused.

### 13. PasswordResetToken  (`password_reset_tokens`)
A one-time link for Forgot Password (company users). Platform admin passwords are reset by another platform admin.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| user_id | UUID | FK -> User | Who asked for the reset |
| token_hash | VARCHAR(255) | UNIQUE | Scrambled one-time token |
| expires_at | TIMESTAMPTZ |  | The link stops working after this |
| used_at | TIMESTAMPTZ | optional | Filled once the link is used |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, User
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: expires_at is after created_at
- **LINK:** Same company: every link to User also carries organization_id, so both rows must be in the same company

### 14. AuditLog  (`audit_logs`)
A diary of who did what. Helpful for approvals, support and handover. It can only be added to, never changed.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | BIGINT | PRIMARY KEY | Unique number of the row |
| organization_id | UUID | FK -> Organization, optional | Which company. Kept even if the user is deleted later. Empty only for a platform admin action that belongs to no company (such as a platform login) |
| user_id | UUID | FK -> User, optional | Which company user did it |
| platform_admin_id | UUID | FK -> PlatformAdmin, optional | Which platform admin did it (create, suspend, support access) |
| action | VARCHAR(100) |  | For example LOGIN or APPROVE_LEAVE |
| entity | VARCHAR(100) |  | Which table was touched |
| entity_id | VARCHAR(64) | optional | Which row was touched |
| details | JSONB | optional | Extra facts about the action |
| ip_address | VARCHAR(45) | optional | Where it came from |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, User, PlatformAdmin
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every company row; a platform action may have none
- **CHECK:** CHECK: user_id and platform_admin_id are never both filled
- **CHECK:** CHECK: organization_id is empty only when platform_admin_id is filled
- **NOTE:** The company login role may only INSERT and SELECT here. UPDATE and DELETE are not granted
- **LINK:** Same company: every link to User also carries organization_id, so both rows must be in the same company Area C. Devices and messages In simple words Devices are the terminals on the wall. Messages are texts shown on their screens. A message can go to many people, so its targets sit in a separate table, and each device that must show it gets a delivery row, so you can see what was sent and what failed. Good to know A device is online when last_seen_at is recent. For many companies use PUSH mode and a secret key per device, so a device can only ever send punches into its own company.

### 15. Device  (`devices`)
A fingerprint or face terminal. It is added with the Enrol form.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| branch_id | UUID | FK -> Branch | Branch where the device hangs |
| name | VARCHAR(150) |  | Device name |
| serial_number | VARCHAR(100) |  | Serial number printed on the device. Unique among active devices in the whole system |
| secret_hash | VARCHAR(255) | optional | Scrambled secret key. A pushing device sends serial + key, so company A can never send into company B |
| secret_rotated_at | TIMESTAMPTZ | optional | When the key was last changed |
| ip_address | VARCHAR(45) | optional | Static IP address. Needed in pull mode |
| port | INTEGER | default 4370 | Network port. 4370 is common for ZKTeco-style devices |
| connection_mode | ConnectionMode | default PUSH | Push (device calls) is the SaaS default. Pull (server calls) only works when the server can reach the device |
| roles | DeviceRole[] | default empty | Registration, Attendance or both (multi select) |
| firmware_version | VARCHAR(50) | optional | Helps with support |
| last_seen_at | TIMESTAMPTZ | optional | Any contact from the device. The dashboard's online status reads this |
| last_sync_at | TIMESTAMPTZ | optional | Last time punches were downloaded or received without error |
| last_sync_error | TEXT | optional | Why the last sync failed. Empty when it worked |
| sync_users | BOOLEAN | default false | Send the branch's employees (PIN and name) to this machine and remove leavers |
| is_active | BOOLEAN | default true | Switch off instead of deleting |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Branch
- **used by:** MessageDelivery, Punch
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (serial_number) where is_active is true: one live device per serial in the whole system. An old, switched-off row keeps its punches and the serial can be enrolled again
- **UNIQUE:** UNIQUE (organization_id, name)
- **CHECK:** CHECK: PULL needs an ip_address; PUSH needs a secret_hash; port is 1 to 65535
- **LINK:** Same company: every link to Branch also carries organization_id, so both rows must be in the same company
- **NOTE:** Switching a device back on counts against max_devices. If a serial is taken by the wrong company, only the platform admin can free it, and the action is logged

### 16. Message  (`messages`)
A text shown on a device screen. Private means one employee. Public means many branches, departments or designations.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| kind | MessageKind |  | Private or public |
| content | TEXT |  | The message text |
| starts_at | TIMESTAMPTZ | default now() | When it starts showing |
| duration_minutes | INTEGER |  | How long it stays on the screen |
| created_by_user_id | UUID | FK -> User, optional | Who wrote it |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, User
- **used by:** MessageTarget, MessageDelivery
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **CHECK:** CHECK: duration_minutes is above 0
- **LINK:** Same company: every link to User also carries organization_id, so both rows must be in the same company

### 17. MessageTarget  (`message_targets`)
Who gets the message. One row for each chosen branch, department, designation or employee.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| message_id | UUID | FK -> Message | The message |
| branch_id | UUID | FK -> Branch, optional | Target branch (or empty) |
| department_id | UUID | FK -> Department, optional | Target department (or empty) |
| designation_id | UUID | FK -> Designation, optional | Target designation (or empty) |
| employee_id | UUID | FK -> Employee, optional | Target employee (or empty) |

- **points to:** Organization, Message, Branch, Department, Designation, Employee
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: exactly one target column is filled
- **UNIQUE:** Four partial unique indexes: the same target cannot be added twice to one message
- **LINK:** Same company: every link to Message, Branch, Department, Designation, Employee also carries organization_id, so both rows must be in the same company

### 18. MessageDelivery  (`message_deliveries`)
Tracks whether each device has received each message.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| message_id | UUID | FK -> Message | The message |
| device_id | UUID | FK -> Device | The device it is sent to |
| status | DeliveryStatus | default PENDING | Pending, sent or failed |
| sent_at | TIMESTAMPTZ | optional | When it was sent |
| error | TEXT | optional | Why it failed |

- **points to:** Organization, Message, Device
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (message_id, device_id)
- **CHECK:** CHECK: a SENT row has sent_at
- **LINK:** Same company: every link to Message, Device also carries organization_id, so both rows must be in the same company Area D. Shifts and schedules In simple words A shift is built in small steps: first the breaks, then a time table (hours plus breaks), then a shift (time table plus the weeks or days it applies). A schedule assignment then gives that shift to people. Good to know Night shifts that end the next day are marked with crosses_midnight on the time table. A night shift counts for the day it starts.

### 19. BreakTime  (`break_times`)
A break window, such as Lunch from 13:00 to 14:00.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(100) |  | Break name |
| start_time | TIME(0) |  | Break starts |
| end_time | TIME(0) |  | Break ends |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization
- **used by:** TimeTableBreak
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)
- **CHECK:** CHECK: end_time is after start_time. A break across midnight is entered as two breaks

### 20. TimeTable  (`time_tables`)
Working hours for one day, with its breaks.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(100) |  | Time table name |
| start_time | TIME(0) |  | Work starts |
| end_time | TIME(0) |  | Work ends |
| crosses_midnight | BOOLEAN | default false | True for night work that ends the next day |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization
- **used by:** TimeTableBreak, Shift
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)
- **CHECK:** CHECK: when crosses_midnight is false, end_time is after start_time; when true, end_time is before start_time

### 21. TimeTableBreak  (`time_table_breaks`)
Link table. Says which breaks belong to a time table (multi select).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| time_table_id | UUID | PART OF KEY, FK -> TimeTable | The time table |
| break_time_id | UUID | PART OF KEY, FK -> BreakTime | A break inside it |
| organization_id | UUID | FK -> Organization | Which company |

- **points to:** TimeTable, BreakTime, Organization
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **LINK:** Same company: every link to TimeTable, BreakTime also carries organization_id, so both rows must be in the same company

### 22. Shift  (`shifts`)
A time table plus the weeks or days it applies to.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| name | VARCHAR(150) |  | Shift name |
| time_table_id | UUID | FK -> TimeTable | The working hours it uses |
| period_type | PeriodType |  | Weekly or daily |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, TimeTable
- **used by:** ShiftPeriodItem, ScheduleAssignment, DailyAttendance
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** UNIQUE (organization_id, name)
- **UNIQUE:** UNIQUE (id, period_type) so each period row can prove it matches its shift
- **LINK:** Same company: every link to TimeTable also carries organization_id, so both rows must be in the same company

### 23. ShiftPeriodItem  (`shift_period_items`)
One chosen week or day of a shift. Weekly shifts store week numbers. Daily shifts store weekdays.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| shift_id | UUID | FK -> Shift | The shift |
| period_type | PeriodType |  | Copy of the shift's type, checked against the shift |
| week_no | SMALLINT | optional | Week of the month, 1 to 5 (weekly shifts) |
| weekday | SMALLINT | optional | 0 = Sunday to 6 = Saturday (daily shifts) |

- **points to:** Organization, Shift
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: a row holds a week or a weekday, not both
- **CHECK:** CHECK: week 1 to 5, weekday 0 to 6
- **CHECK:** CHECK: a WEEKLY row has a week and no weekday; a DAILY row has a weekday and no week
- **LINK:** (shift_id, period_type) to Shift (id, period_type): a weekly shift cannot hold daily rows
- **UNIQUE:** Two partial unique indexes: UNIQUE (shift_id, week_no) where set, and UNIQUE (shift_id, weekday) where set. The old single key let repeats through because empty values never match
- **LINK:** Same company: every link to Shift also carries organization_id, so both rows must be in the same company

### 24. ScheduleAssignment  (`schedule_assignments`)
Gives a shift to a department, a group or one employee for a date range.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| shift_id | UUID | FK -> Shift | The shift being given |
| target_type | AssignTarget |  | Department, group or employee |
| department_id | UUID | FK -> Department, optional | Used when the target is a department |
| employee_group_id | UUID | FK -> EmployeeGroup, optional | Used when the target is a group |
| employee_id | UUID | FK -> Employee, optional | Used when the target is one employee |
| start_date | DATE |  | First day it applies |
| end_date | DATE | optional | Last day. Empty means no end date |
| created_by_user_id | UUID | FK -> User, optional | Who made the assignment |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Shift, Department, EmployeeGroup, Employee, User
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: exactly one target is filled, and it is the one named by target_type
- **CHECK:** CHECK: end date is not before start date
- **UNIQUE:** Three partial unique indexes: one (target, start_date) each for employee, group and department, so two assignments cannot tie on the same start day
- **LINK:** Same company: every link to Shift, Department, EmployeeGroup, Employee, User also carries organization_id, so both rows must be in the same company Area E. Rules and alerts In simple words A rule set is one block of settings: weekends, overtime, late and early rules, and alerts. Holidays hang under a rule set. The scope has three kinds (global, department, group), so one table with a scope column covers all three. Good to know The scope's late rule says 'XX to YY minutes is a half day, YY and above is a full day'. That is stored as two numbers: where half day starts and where full day starts. v3 makes sure one department or group can never be hit by two competing rule sets.

### 25. RuleSet  (`rule_sets`)
One set of attendance rules. Its scope says if it is global, for chosen departments or for one group. Overtime, late and alert settings sit on the same row.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company |
| scope | RuleScope |  | Global, department or group |
| name | VARCHAR(150) |  | Rule set name |
| employee_group_id | UUID | FK -> EmployeeGroup, optional | Used only when the scope is GROUP |
| weekend_days | INTEGER[] | default empty | Weekend weekdays, 0 = Sunday. Empty list means none |
| weekend_color | VARCHAR(20) | optional | Colour chosen from the list |
| overtime_mode | OvertimeMode | default DISABLED | Disabled, approval or automatic |
| compensate_enabled | BOOLEAN | default false | Compensate switch |
| weekend_ot_enabled | BOOLEAN | default false | Count overtime on weekends |
| weekend_ot_min_minutes | INTEGER | optional | Weekend overtime range: minimum |
| weekend_ot_max_minutes | INTEGER | optional | Weekend overtime range: maximum |
| holiday_ot_enabled | BOOLEAN | default false | Count overtime on holidays |
| holiday_ot_min_minutes | INTEGER | optional | Holiday overtime range: minimum |
| holiday_ot_max_minutes | INTEGER | optional | Holiday overtime range: maximum |
| weekly_ot_enabled | BOOLEAN | default false | Count weekly overtime |
| weekly_ot_min_minutes | INTEGER | optional | Weekly overtime range: minimum |
| weekly_ot_max_minutes | INTEGER | optional | Weekly overtime range: maximum |
| late_half_day_from_min | INTEGER | optional | XX: minutes late where a half day starts |
| late_full_day_from_min | INTEGER | optional | YY: minutes late where a full day starts |
| early_half_day_from_min | INTEGER | optional | XX: minutes early where a half day starts |
| early_full_day_from_min | INTEGER | optional | YY: minutes early where a full day starts |
| late_grace_minutes | INTEGER | default 0 | Lateness up to this counts as 0; beyond it counts in full |
| early_grace_minutes | INTEGER | default 0 | Leaving early up to this counts as 0; beyond it counts in full |
| missing_checkout_result | MissingCheckoutResult | default INCOMPLETE | Incomplete or absent |
| alert_late_limit | INTEGER | optional | Alert when late count goes over this |
| alert_early_leave_limit | INTEGER | optional | Alert when early-leave count goes over this |
| alert_absence_limit | INTEGER | optional | Alert when absence count goes over this |
| alert_frequency | AlertFrequency | default NONE | Daily, weekly, monthly or no alert |
| alert_weekday | SMALLINT | optional | 0 = Sunday to 6 = Saturday, when weekly |
| alert_month_day | SMALLINT | optional | 1 to 31, when monthly |
| is_active | BOOLEAN | default true | Switch off instead of deleting |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, EmployeeGroup
- **used by:** RuleSetDepartment, Holiday, AlertLog, DailyAttendance
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **UNIQUE:** Only one GLOBAL rule set per company (partial unique index on organization_id where scope = GLOBAL)
- **UNIQUE:** UNIQUE (employee_group_id) where scope = GROUP: one rule set per group
- **UNIQUE:** UNIQUE (organization_id, name); UNIQUE (id, scope) so department links can prove their scope
- **CHECK:** CHECK: scope is GROUP exactly when employee_group_id is filled
- **CHECK:** CHECK: alert weekday 0 to 6, alert day of month 1 to 31; WEEKLY needs a weekday and MONTHLY needs a day of month; every weekend day is 0 to 6
- **CHECK:** CHECK: half-day minutes are below full-day minutes; each overtime minimum is not above its maximum; all minutes are 0 or more
- **LINK:** Same company: every link to EmployeeGroup also carries organization_id, so both rows must be in the same company
- **Note:** The groups of settings inside this table (weekends, overtime, calculation, alerts) are only for reading. Day 31 in a short month sends on the last day of that month.

### 26. RuleSetDepartment  (`rule_set_departments`)
Link table. Says which departments a DEPARTMENT rule set applies to (multi select).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| rule_set_id | UUID | PART OF KEY, FK -> RuleSet | The rule set |
| department_id | UUID | PART OF KEY, FK -> Department | A department it covers |
| organization_id | UUID | FK -> Organization | Which company |
| scope | RuleScope | default DEPARTMENT | Always DEPARTMENT. Proves the rule set is a department rule set |

- **points to:** RuleSet, Department, Organization
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: scope = DEPARTMENT; (rule_set_id, scope) to RuleSet (id, scope)
- **UNIQUE:** UNIQUE (department_id): a department sits in only one department rule set, so no two rules can fight
- **LINK:** Same company: every link to RuleSet, Department also carries organization_id, so both rows must be in the same company

### 26b. RuleSetEmployee  (`rule_set_employees`)
Link table. Says which people an EMPLOYEE (personal) rule set applies to (multi select).

| Column | Type | Rules | Meaning |
|---|---|---|---|
| rule_set_id | UUID | PART OF KEY, FK -> RuleSet (cascade) | The rule set |
| employee_id | UUID | PART OF KEY, FK -> Employee (cascade) | A person it covers |
| organization_id | UUID | FK -> Organization | Which company |
| scope | RuleScope | default EMPLOYEE | Always EMPLOYEE |

- **points to:** RuleSet, Employee, Organization
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** scope = EMPLOYEE
- **UNIQUE:** UNIQUE (employee_id): a person sits in only one personal rule set, so no two personal rules can fight
- **Order:** personal, then group, then department, then Global

### 27. Holiday  (`holidays`)
A holiday with a date range. It belongs to a rule set, so it can be global, for departments or for a group.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| rule_set_id | UUID | FK -> RuleSet | The rule set that owns the holiday |
| name | VARCHAR(150) |  | Holiday name |
| start_date | DATE |  | First day |
| end_date | DATE |  | Last day |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, RuleSet
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **CHECK:** CHECK: end date is not before start date
- **LINK:** Same company: every link to RuleSet also carries organization_id, so both rows must be in the same company

### 28. AlertLog  (`alert_logs`)
A record of every alert the system sent, or tried to send.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| rule_set_id | UUID | FK -> RuleSet | The rule set whose limit was crossed |
| employee_id | UUID | FK -> Employee | The person the alert is about |
| alert_type | AlertType |  | Late, early leave or absence |
| period_start | DATE |  | First day counted |
| period_end | DATE |  | Last day counted |
| count_found | INTEGER |  | How many times it happened |
| limit_value | INTEGER |  | The limit that was crossed |
| recipient_emails | TEXT[] | optional | Everyone the email went to (head of department and HR). Replaces the single recipient_email |
| status | AlertStatus | default PENDING | Pending, sent or failed |
| sent_at | TIMESTAMPTZ | optional | When it was sent |
| error | TEXT | optional | Why it failed |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, RuleSet, Employee
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (rule_set_id, employee_id, alert_type, period_start, period_end), so the same alert is made only once
- **CHECK:** CHECK: period end is not before period start; count_found is above limit_value; a SENT row has sent_at
- **LINK:** Same company: every link to RuleSet, Employee also carries organization_id, so both rows must be in the same company Area F. Punches and results In simple words Punches are the raw facts from the devices and never change. Daily attendance is the opinion: what those punches mean for each person on each day. If rules change, calculate those days again. Good to know Punch uses a big number id (BIGINT) because it grows the fastest. With many companies it grows much faster, see section 6.

### 29. Punch  (`punches`)
Every punch exactly as received. Never edited. This is the proof of what happened.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | BIGINT | PRIMARY KEY | Unique number of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| device_id | UUID | FK -> Device, optional | Which device sent it (empty for a manual log) |
| employee_id | UUID | FK -> Employee, optional | Who punched (empty if the PIN is unknown) |
| device_pin | VARCHAR(20) | optional | The PIN as the device sent it |
| punched_at | TIMESTAMPTZ |  | When it happened, converted from branch local time |
| punch_state | PunchState | default UNKNOWN | Check in, check out, break, overtime |
| verify_mode | VerifyMode | optional | Finger, face, card or PIN |
| source | PunchSource |  | Pull, push or manual |
| request_id | UUID | FK -> Request, optional | Set when an approved manual log made this row |
| raw_payload | JSONB | optional | The original message from the device |
| received_at | TIMESTAMPTZ | default now() | When the server received it |

- **points to:** Organization, Device, Employee, Request
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (device_id, device_pin, punched_at): the duplicate guard
- **UNIQUE:** UNIQUE (request_id) where request_id is set, so one approved manual log makes only one punch
- **CHECK:** CHECK: a DEVICE_PULL or DEVICE_PUSH punch has a device and a PIN and no request; a MANUAL punch has a request and an employee and no device. This also closes the hole where an empty PIN let duplicates through
- **NOTE:** Append-only. The company login role may INSERT and SELECT. UPDATE is allowed on employee_id only (to link an unknown PIN later). DELETE is not granted
- **LINK:** Same company: every link to Device, Employee, Request also carries organization_id, so both rows must be in the same company
- **Note:** Punch uses a big number id (BIGINT) because it grows the fastest. In a many-company system the table grows much faster, see section 6.

### 30. DailyAttendance  (`daily_attendances`)
The worked-out result for one person on one day. It can be recalculated any time from the raw punches.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| employee_id | UUID | FK -> Employee | The person |
| work_date | DATE |  | The day (for a night shift, the day it started) |
| branch_id | UUID | FK -> Branch | Branch the person worked for on that day. A copy, so later transfers do not change old results |
| department_id | UUID | FK -> Department | Department on that day. A copy, kept for the same reason |
| shift_id | UUID | FK -> Shift, optional | Shift that applied that day |
| rule_set_id | UUID | FK -> RuleSet, optional | Rule set used for the calculation |
| status | DayStatus |  | Present, absent, half day, leave and so on |
| day_type | VARCHAR(10) | default WORKING | WORKING, WEEKEND or HOLIDAY for that day |
| provisional | BOOLEAN | default false | True while the day is still running, so the result can still change |
| first_in_at | TIMESTAMPTZ | optional | First punch in |
| last_out_at | TIMESTAMPTZ | optional | Last punch out |
| worked_minutes | INTEGER | default 0 | Time worked |
| break_minutes | INTEGER | default 0 | Time on breaks |
| late_minutes | INTEGER | default 0 | Minutes late |
| early_leave_minutes | INTEGER | default 0 | Minutes left early |
| overtime_minutes | INTEGER | default 0 | Overtime counted |
| leave_request_id | UUID | FK -> Request, optional | The approved leave behind a LEAVE day |
| calculated_at | TIMESTAMPTZ | default now() | When this row was last calculated |

- **points to:** Organization, Employee, Branch, Department, Shift, RuleSet, Request
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (employee_id, work_date): one result per person per day
- **CHECK:** FOREIGN KEY (organization_id, branch_id, department_id) to Department (organization_id, branch_id, id). Not in the schema yet: drizzle-kit push adds foreign keys before new indexes, so it would fail. The engine always copies a matching branch and department
- **CHECK:** CHECK: day_type is WORKING, WEEKEND or HOLIDAY
- **CHECK:** CHECK: leave_request_id is filled exactly when status is LEAVE; all minutes are 0 or more; last_out_at is not before first_in_at
- **LINK:** Same company: every link to Employee, Branch, Department, Shift, RuleSet, Request also carries organization_id, so both rows must be in the same company Area G. Approvals In simple words Manual logs, leave, overtime and training all follow the same life: add, approve, reject, revoke. One request table and one history table cover all four. Fields that only some types use stay empty for the others, and a CHECK rule makes sure the right ones are filled. Good to know A manual log that is revoked must stop counting. The calculation only counts a MANUAL punch while its request is still APPROVED.

### 31. Request  (`requests`)
One manual log, leave, overtime or training request. One table for all four keeps approvals simple.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| employee_id | UUID | FK -> Employee | The person the request is for |
| type | RequestType |  | Manual log, leave, overtime or training |
| status | RequestStatus | default PENDING | Pending, approved, rejected or revoked |
| start_at | TIMESTAMPTZ | optional | Start of leave, overtime or training |
| end_at | TIMESTAMPTZ | optional | End of leave, overtime or training |
| punch_time | TIMESTAMPTZ | optional | Manual log only: the punch time |
| punch_state | PunchState | optional | Manual log only: in, out and so on |
| reason | TEXT | optional | Apply reason |
| auto_approved | BOOLEAN | default false | True when 'Auto approve' was ticked |
| created_by_user_id | UUID | FK -> User, optional | Who added the request |
| decided_by_user_id | UUID | FK -> User, optional | Who approved, rejected or revoked it |
| decided_at | TIMESTAMPTZ | optional | When the decision was made |
| created_at | TIMESTAMPTZ | default now() | When the row was added |
| updated_at | TIMESTAMPTZ |  | When the row last changed |

- **points to:** Organization, Employee, User
- **used by:** Punch, DailyAttendance, RequestHistory
- **company boundary:** Direct. organization_id is on every row
- **UNIQUE:** UNIQUE (organization_id, id) so rows that point here can prove they are in the same company
- **CHECK:** CHECK: a manual log has a punch time and state and no start or end. Leave, overtime and training have a start and a later end and no punch fields
- **CHECK:** CHECK: a PENDING request has no decision fields; every other status has decided_by_user_id and decided_at
- **CHECK:** EXCLUDE (needs the btree_gist extension): one employee cannot have two PENDING or APPROVED leave requests that overlap in time
- **NOTE:** The person who decides must not be the employee the request is for. The app checks this; a database trigger is the second lock
- **LINK:** Same company: every link to Employee, User also carries organization_id, so both rows must be in the same company

### 32. RequestHistory  (`request_histories`)
Every step in the life of a request. Shows who did what and when. It can only be added to.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| request_id | UUID | FK -> Request | The request |
| action | RequestAction |  | Created, approved, rejected, revoked |
| by_user_id | UUID | FK -> User, optional | Who did it |
| note | TEXT | optional | Optional comment |
| created_at | TIMESTAMPTZ | default now() | When the row was added |

- **points to:** Organization, Request, User
- **used by:** nothing
- **company boundary:** Direct. organization_id is on every row
- **NOTE:** Append-only, like AuditLog: INSERT and SELECT only
- **LINK:** Same company: every link to Request, User also carries organization_id, so both rows must be in the same company

## Added by the attendance engine (Module 12)

### AttendanceRecalcQueue  (`attendance_recalc_queue`)
One person-day whose inputs changed and must be worked out again.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | BIGSERIAL | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| employee_id | UUID | FK -> Employee | The person |
| work_date | DATE |  | The day to work out again |
| queued_at | TIMESTAMPTZ | default now() | Last time something asked for this day |
| attempts | SMALLINT | default 0 | Failed tries so far |
| lease_until | TIMESTAMPTZ | optional | A worker is busy with the row until then |
| not_before | TIMESTAMPTZ | default now() | Do not try before then (back-off after a failure) |
| last_error | TEXT | optional | Error of the last failed try |

- **UNIQUE:** UNIQUE (employee_id, work_date): one row per person-day
- **Note:** Writers always upsert and move queued_at forward. The worker deletes a row only if queued_at is still the value it claimed, so a change made during a calculation is never lost.

### AttendanceSweep  (`attendance_sweeps`)
How far each company's finished days have been queued. Moving it forward writes absent days and fills in history, and it catches up by itself after a suspension.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| organization_id | UUID | PRIMARY KEY, FK -> Organization | The company |
| swept_through | DATE |  | Last day queued for every employee |
| updated_at | TIMESTAMPTZ | default now() | When it last moved |
## Added by the Biometric PINs module

### DeviceUser  (`device_users`)
One employee on one machine: what we want there and what the machine last confirmed. Rows that are not DONE are the work queue; the newest change wins.

| Column | Type | Rules | Meaning |
|---|---|---|---|
| id | UUID | PRIMARY KEY | Unique ID of the row |
| organization_id | UUID | FK -> Organization | Which company the row belongs to |
| device_id | UUID | FK -> Device (cascade) | The machine |
| employee_id | UUID | FK -> Employee (cascade) | The person |
| pin | VARCHAR(20) |  | The PIN that should be on the machine |
| previous_pin | VARCHAR(20) | optional | The old PIN to delete first after a PIN change |
| name | VARCHAR(100) |  | Name sent to the machine |
| wanted | VARCHAR(10) |  | PRESENT (should be on it) or ABSENT (should be removed) |
| state | VARCHAR(12) | default PENDING | PENDING, SENT, DONE, FAILED or UNSUPPORTED |
| command_seq | BIGINT | default nextval(device_user_cmd_seq) | New on every change; the machine command id is command_seq * 10 + part |
| attempts | SMALLINT | default 0 | Tries so far |
| lease_until | TIMESTAMPTZ | optional | Sent and waiting for an answer until then |
| not_before | TIMESTAMPTZ | default now() | Do not try before then (back-off after a refusal) |
| last_error | TEXT | optional | Why it failed or cannot be sent, in words |
| done_at | TIMESTAMPTZ | optional | When the machine confirmed |
| updated_at | TIMESTAMPTZ | default now() | When the row last changed |

- **UNIQUE:** UNIQUE (device_id, employee_id); UNIQUE (command_seq)
- **CHECK:** wanted is PRESENT or ABSENT; state is one of the five values
- **Note:** A row whose removal the machine confirmed is deleted. Switching sync off for a machine deletes its rows and leaves the machine as it is.
