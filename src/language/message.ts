export const messages = {
  error: {
    auth: {
      phoneOrEmailInUse: "شماره تلفن یا ایمیل قبلاً استفاده شده است",
      invalidCredentials: "اطلاعات ورود نامعتبر است",
      accountNotActive: "حساب کاربری فعال نیست",
      notAuthorizedAdminPanel: "شما مجاز به ورود به پنل مدیریت نیستید",
      refreshTokenNotFound: "توکن تازه‌سازی یافت نشد",
      invalidRefreshToken: "توکن تازه‌سازی نامعتبر است",
      userNotFound: "کاربر یافت نشد",
      fullNameRequired: "نام کامل الزامی است",
      phoneRequired: "شماره تلفن الزامی است",
      invalidEmail: "ایمیل نامعتبر است",
      passwordMinLength: "رمز عبور باید حداقل ۸ کاراکتر باشد",
      identifierRequired: "شماره تلفن یا ایمیل الزامی است",
      passwordRequired: "رمز عبور الزامی است",
      phoneNumberLength: "شماره تلفن باید ۱۱ رقم باشد",
      userNotAdmin: "کاربر مورد نظر ادمین نیست",
      cannotRevokeAdminFromSuperAdmin: "نمی‌توان دسترسی ادمین را از سوپر ادمین گرفت",
      forbidden: "شما مجاز به انجام این عملیات نیستید",
    },
    organization: {
      nameRequired: "نام باشگاه الزامی است",
      notFound: "باشگاه یافت نشد",
      notAuthorized: "شما مجاز به دسترسی به این باشگاه نیستید",
      managerRequired: "انتخاب مدیر سازمان الزامی است",
      managerNotFound: "مدیر سازمان یافت نشد",
      managerNotActive: "حساب مدیر سازمان فعال نیست",
      alreadyDeleted: "باشگاه قبلاً حذف شده است",
      notDeleted: "باشگاه حذف نشده است",
    },
    team: {
      nameRequired: "نام تیم الزامی است",
      notFound: "تیم یافت نشد",
      notAuthorized: "شما مجاز به دسترسی به این تیم نیستید",
      organizationNotFound: "سازمان مورد نظر یافت نشد",
      alreadyDeleted: "تیم قبلاً حذف شده است",
      notDeleted: "تیم حذف نشده است",
      seasonNotFound: "فصل مورد نظر یافت نشد",
      userNotFound: "کاربر مورد نظر یافت نشد",
      userNotActive: "کاربر مورد نظر فعال نیست",
      coachOnlyManagesPlayer: "مربی فقط می‌تواند بازیکنان را مدیریت کند، نه مربیان دیگر",
      memberAlreadyExists: "این عضو قبلاً در راستر تیم برای این فصل ثبت شده است",
      jerseyConflict: "شماره پیراهن تکراری است",
      rosterMemberNotFound: "عضو تیم یافت نشد",
      cannotRemoveOwnHeadCoach: "مربی اصلی نمی‌تواند خود را حذف کند",
      userMissingRole: "کاربر مورد نظر نقش مورد نیاز را ندارد",
      headCoachAlreadyExists:
        "مربی اصلی این تیم در فصل مورد نظر قبلاً تعیین شده است",
      headCoachRequiredRole: "فقط مربیان می‌توانند سر مربی باشند",
      headCoachAssignForbidden: "فقط مدیر سازمان یا ادمین می‌تواند سرمربی تعیین کند",
      memberInActiveLeague:
        "این عضو در راستر لیگی که در جریان یا تمام‌شده است ثبت شده و قابل حذف یا تغییر نیست",
      inOpenLeague:
        "این تیم در لیگی که در حال ثبت‌نام یا فعال است ثبت شده و قابل حذف نیست",
      hasGames: "این تیم بازی ثبت‌شده دارد و قابل حذف نیست",
    },
    leagueEdition: {
      notFound: "دوره‌ی لیگ یافت نشد",
      cutoffMissing: "برای این رده سنی در این فصل حدنصاب سنی ثبت نشده است",
      alreadyExists: "برای این لیگ در این فصل قبلاً دوره ثبت شده است",
      finishedLocked: "دوره‌ی لیگ تمام‌شده قابل ویرایش نیست",
      deleteNotAllowed: "فقط دوره‌ی لیگ غیرفعال یا در حال ثبت‌نام قابل حذف است",
      hasTeams: "این دوره‌ی لیگ دارای تیم ثبت‌نام‌شده است و قابل حذف نیست",
      hasDependents: "این دوره‌ی لیگ دارای رکورد وابسته است و قابل حذف نیست",
      hasGames: "این دوره‌ی لیگ دارای بازی است و این عملیات روی آن امکان‌پذیر نیست",
      teamHasGames: "این تیم در این دوره بازی ثبت‌شده دارد و قابل حذف از دوره نیست",
      minTeamsRequired: "برای شروع دوره‌ی لیگ حداقل دو تیم ثبت‌نام‌شده لازم است",
      teamWithoutPlayers:
        "هر تیم برای شروع دوره‌ی لیگ باید حداقل یک بازیکن در راستر داشته باشد",
      statusChangeForbidden:
        "تغییر وضعیت این دوره‌ی لیگ فقط توسط سوپر ادمین مجاز است",
      registrationClosed:
        "ثبت‌نام و ویرایش راستر در وضعیت فعلی دوره‌ی لیگ امکان‌پذیر نیست",
      rosterClosed: "مهلت ثبت‌نام و ویرایش راستر این دوره‌ی لیگ به پایان رسیده است",
      registrationRequiresValidDeadline:
        "برای وضعیت ثبت‌نام باید مهلت ثبت‌نام مشخص و امروز به بعد باشد",
      notAuthorized: "شما مجاز به انجام این عملیات در این دوره‌ی لیگ نیستید",
      cannotUnregisterInActive: "حذف تیم از دوره‌ی لیگ فعال امکان‌پذیر نیست",
      endDateBeforeStartDate: "تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.",
    },
    leagueSeries: {
      notFound: "لیگ یافت نشد",
      nameRequired: "نام لیگ الزامی است",
      nameExists: "لیگ دیگری با این نام در همین رده سنی ثبت شده است",
      hasEditions: "این لیگ دارای دوره است و قابل حذف نیست",
    },
    leagueFormat: {
      winPointsRequired: "امتیاز برد الزامی است",
      lossPointsRequired: "امتیاز باخت الزامی است",
      winPointsMustExceedLoss: "امتیاز برد باید بیشتر از امتیاز باخت باشد",
      groupRoundTypeRequired: "نوع دور مسابقات گروهی الزامی است",
      qualifiersRequired: "تعداد صعود‌کننده‌ی هر گروه الزامی است",
      locked: "پس از شروع اولین بازی، ساختار دوره‌ی لیگ قابل تغییر نیست",
      hasGroups:
        "این دوره‌ی لیگ دارای گروه است و تغییر به حذفی مستقیم امکان‌پذیر نیست",
      tooManyGroups:
        "این دوره‌ی لیگ بیش از یک گروه دارد و تغییر به تک‌گروهی امکان‌پذیر نیست",
    },
    leagueTeam: {
      notFound: "تیم در این لیگ یافت نشد",
      alreadyRegistered: "این تیم قبلاً در این لیگ ثبت‌نام شده است",
      teamNotActive: "تیم یا سازمان آن فعال نیست",
      noSeasonRoster: "این تیم در فصل این لیگ راستر فعالی ندارد",
    },
    leagueRoster: {
      notFound: "عضو راستر لیگ یافت نشد",
      teamMemberNotFound:
        "عضو انتخاب‌شده در راستر فعال این تیم در فصل لیگ یافت نشد",
      alreadyInRoster: "این عضو قبلاً در راستر لیگ ثبت شده است",
      birthDateRequired: "تاریخ تولد بازیکن ثبت نشده است",
      ageIneligible: "سن بازیکن با رده سنی این لیگ مطابقت ندارد",
      playerInOtherTeam: "این بازیکن در تیم دیگری از همین لیگ ثبت شده است",
      headCoachRowManagerOnly:
        "افزودن یا حذف سرمربی در راستر لیگ فقط توسط مدیر سازمان یا ادمین مجاز است",
      ownRowLocked: "سرمربی نمی‌تواند ردیف خودش را در راستر لیگ تغییر دهد",
    },
    group: {
      notFound: "گروه یافت نشد",
      nameRequired: "نام گروه الزامی است",
      nameTooLong: "نام گروه نمی‌تواند بیش از ۱۰۰ کاراکتر باشد",
      updateFieldRequired: "حداقل یکی از فیلدها باید ارسال شود",
      nameExists: "گروه دیگری با این نام در این لیگ ثبت شده است",
      formatNotGrouped:
        "گروه‌بندی فقط در لیگ با ساختار گروهی امکان‌پذیر است",
      singleGroupOnly: "در این ساختار فقط یک گروه مجاز است",
      teamNotInGroup: "این تیم در این گروه قرار ندارد",
      teamAssignConflict: "این تیم در گروه دیگری ثبت شده است",
      hasGames:
        "این گروه در دوره‌ی لیگ بازی دارد؛ ترکیب تیم‌های آن قابل تغییر و خود گروه قابل حذف نیست",
    },
    season: {
      nameRequired: "نام فصل الزامی است",
      notFound: "فصل یافت نشد",
      hasDependents:
        "این فصل هنوز رکوردهای وابسته (مانند لیست تیم‌ها) دارد و قابل حذف نیست.",
      endDateBeforeStartDate: "تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.",
    },
    ageCategory: {
      nameRequired: "نام رده سنی الزامی است",
      notFound: "رده سنی یافت نشد",
      nameExists: "رده سنی با این نام قبلاً ثبت شده است",
      inUse:
        "این رده سنی دارای حدنصاب سنی است؛ ابتدا حدنصاب‌های آن را حذف کنید",
      hasSeries: "این رده سنی دارای لیگ است و قابل حذف نیست",
    },
    ageCategoryCutoff: {
      notFound: "حدنصاب سنی یافت نشد",
      alreadyExists: "برای این رده سنی و فصل قبلاً حدنصاب ثبت شده است",
      inUse: "این حدنصاب سنی دارای رکورد وابسته است و قابل ویرایش یا حذف نیست",
    },
    player: {
      notFound: "بازیکن یافت نشد",
    },
    coach: {
      notFound: "مربی یافت نشد",
    },
    referee: {
      notFound: "داور یافت نشد",
    },
    upload: {
      largeFile: "فایل بسیار بزرگ است",
    },
    user: {
      notFound: "کاربر یافت نشد",
      currentPasswordIncorrect: "رمز عبور فعلی نادرست است",
      avatarNotFound: "آواتار یافت نشد",
      avatarRequired: "فایل آواتار الزامی است",
    },
    game: {
      notFound: "بازی یافت نشد",
      formatRequired: "ساختار دوره‌ی لیگ هنوز مشخص نشده است",
      formatNotGrouped: "بازی فقط در ساختار گروهی دوره‌ی لیگ قابل ساخت است",
      leagueNotActive: "بازی فقط در دوره‌ی لیگ فعال قابل ساخت است",
      sameTeam: "تیم خانه و میهمان نمی‌توانند یکی باشند",
      teamNotGrouped: "هر دو تیم باید در یک گروه باشند",
      teamsNotInSameGroup: "تیم‌های این بازی در یک گروه نیستند",
      pairLimitReached: "سهمیه‌ی بازی‌های این دو تیم تکمیل شده است",
      rescheduleSourceInvalid: "بازی مبدأ برای برگزاری مجدد معتبر نیست",
      scheduleLocked: "زمان‌بندی این بازی دیگر قابل تغییر نیست",
      statusLocked: "تغییر وضعیت این بازی مجاز نیست",
      cancelReasonNotAllowed:
        "دلیل لغو فقط همراه وضعیت کنسل‌شده قابل ارسال است",
      scoreInvalid: "امتیازها باید عدد صحیح و غیرمنفی باشند",
      tieNotAllowed: "در بسکتبال نتیجه‌ی مساوی ثبت نمی‌شود",
      forfeitTeamInvalid: "تیم فورفیت‌کننده باید یکی از دو تیم این بازی باشد",
      timeInvalid: "ساعت بازی باید به‌صورت HH:mm و معتبر باشد",
      alreadyRescheduled:
        "برای این بازی کنسل‌شده قبلاً بازی جایگزین ثبت شده است",
      noResultToClear: "برای این بازی نتیجه‌ای ثبت نشده است",
      updateFieldRequired: "حداقل یکی از فیلدها باید ارسال شود",
      deleteNotAllowed: "فقط بازی برنامه‌ریزی‌شده یا کنسل‌شده قابل حذف است",
      hasReplacement: "این بازی کنسل‌شده جایگزین دارد و قابل حذف نیست",
      dateTimeTogether: "تاریخ و ساعت باید همزمان وارد شوند",
    },
  },
  success: {
    auth: {
      accountCreated: "حساب کاربری با موفقیت ایجاد شد",
      loginSuccessful: "ورود با موفقیت انجام شد",
      tokenRefreshed: "توکن با موفقیت تازه‌سازی شد",
      loggedOut: "خروج با موفقیت انجام شد",
      accountDeleted: "حساب کاربری با موفقیت حذف شد",
      userCreated: "کاربر با موفقیت ایجاد شد",
      userDeleted: "کاربر با موفقیت حذف شد",
      adminStatusUpdated: "وضعیت مدیریت کاربر با موفقیت به‌روزرسانی شد",
      permissionsUpdated: "دسترسی‌ها با موفقیت به‌روزرسانی شد",
      permissionsFetched: "دسترسی‌ها با موفقیت دریافت شد",
      permissionCatalogFetched: "فهرست دسترسی‌ها با موفقیت دریافت شد",
    },
    organization: {
      list: "لیست باشگاه‌ها با موفقیت دریافت شد",
      found: "باشگاه با موفقیت دریافت شد",
      created: "باشگاه با موفقیت ایجاد شد",
      updated: "باشگاه با موفقیت به‌روزرسانی شد",
      deleted: "باشگاه با موفقیت حذف شد",
      restored: "باشگاه با موفقیت بازیابی شد",
    },
    team: {
      list: "لیست تیم‌ها با موفقیت دریافت شد",
      found: "تیم با موفقیت دریافت شد",
      created: "تیم با موفقیت ایجاد شد",
      updated: "تیم با موفقیت به‌روزرسانی شد",
      deleted: "تیم با موفقیت حذف شد",
      restored: "تیم با موفقیت بازیابی شد",
      logoUpdated: "لوگوی تیم با موفقیت به‌روزرسانی شد",
      rosterList: "لیست اعضای تیم با موفقیت دریافت شد",
      rosterMemberAdded: "عضو جدید با موفقیت به تیم اضافه شد",
      rosterMemberUpdated: "عضو تیم با موفقیت به‌روزرسانی شد",
      rosterMemberRemoved: "عضو با موفقیت از تیم حذف شد",
    },
    season: {
      list: "لیست فصل‌ها با موفقیت دریافت شد",
      found: "فصل با موفقیت دریافت شد",
      created: "فصل با موفقیت ایجاد شد",
      updated: "فصل با موفقیت به‌روزرسانی شد",
      deleted: "فصل با موفقیت حذف شد",
    },
    ageCategory: {
      list: "لیست رده‌های سنی با موفقیت دریافت شد",
      found: "رده سنی با موفقیت دریافت شد",
      created: "رده سنی با موفقیت ایجاد شد",
      updated: "رده سنی با موفقیت به‌روزرسانی شد",
      deleted: "رده سنی با موفقیت حذف شد",
    },
    ageCategoryCutoff: {
      list: "لیست حدنصاب‌های سنی با موفقیت دریافت شد",
      found: "حدنصاب سنی با موفقیت دریافت شد",
      created: "حدنصاب سنی با موفقیت ایجاد شد",
      updated: "حدنصاب سنی با موفقیت به‌روزرسانی شد",
      deleted: "حدنصاب سنی با موفقیت حذف شد",
    },
    leagueEdition: {
      list: "لیست دوره‌های لیگ با موفقیت دریافت شد",
      found: "دوره‌ی لیگ با موفقیت دریافت شد",
      created: "دوره‌ی لیگ با موفقیت ایجاد شد",
      updated: "دوره‌ی لیگ با موفقیت به‌روزرسانی شد",
      deleted: "دوره‌ی لیگ با موفقیت حذف شد",
      statusUpdated: "وضعیت دوره‌ی لیگ با موفقیت تغییر کرد",
      myList: "دوره‌های لیگ شما با موفقیت دریافت شد",
    },
    leagueSeries: {
      list: "لیست لیگ‌ها با موفقیت دریافت شد",
      found: "لیگ با موفقیت دریافت شد",
      created: "لیگ با موفقیت ایجاد شد",
      updated: "لیگ با موفقیت به‌روزرسانی شد",
      deleted: "لیگ با موفقیت حذف شد",
    },
    leagueStatuses: {
      fetched: "وضعیت‌های لیگ با موفقیت دریافت شد",
    },
    leagueFormat: {
      found: "ساختار لیگ با موفقیت دریافت شد",
      updated: "ساختار لیگ با موفقیت به‌روزرسانی شد",
    },
    leagueFormats: {
      fetched: "ساختارهای لیگ با موفقیت دریافت شد",
    },
    groupRoundTypes: {
      fetched: "انواع دور مسابقات گروهی با موفقیت دریافت شد",
    },
    gameStatuses: {
      fetched: "وضعیت‌های بازی با موفقیت دریافت شد",
    },
    leagueTeam: {
      list: "لیست تیم‌های لیگ با موفقیت دریافت شد",
      eligibleList: "لیست تیم‌های قابل ثبت‌نام با موفقیت دریافت شد",
      registered: "تیم با موفقیت در لیگ ثبت‌نام شد",
      removed: "تیم با موفقیت از لیگ حذف شد",
      myList: "تیم‌های شما در این لیگ با موفقیت دریافت شد",
      found: "تیم لیگ با موفقیت دریافت شد",
    },
    leagueRoster: {
      list: "راستر لیگ با موفقیت دریافت شد",
      candidates: "لیست اعضای قابل انتخاب با موفقیت دریافت شد",
      added: "اعضا با موفقیت به راستر لیگ اضافه شدند",
      removed: "عضو با موفقیت از راستر لیگ حذف شد",
    },
    group: {
      list: "لیست گروه‌ها با موفقیت دریافت شد",
      created: "گروه با موفقیت ایجاد شد",
      updated: "گروه با موفقیت به‌روزرسانی شد",
      deleted: "گروه با موفقیت حذف شد",
      unassignedList: "لیست تیم‌های بدون گروه با موفقیت دریافت شد",
      teamAssigned: "تیم با موفقیت در گروه قرار گرفت",
      teamRemoved: "تیم با موفقیت از گروه حذف شد",
      publicList: "لیست گروه‌ها با موفقیت دریافت شد",
    },
    game: {
      list: "لیست بازی‌ها با موفقیت دریافت شد",
      found: "بازی با موفقیت دریافت شد",
      created: "بازی با موفقیت ایجاد شد",
      updated: "بازی با موفقیت به‌روزرسانی شد",
      statusUpdated: "وضعیت بازی با موفقیت تغییر کرد",
      resultSaved: "نتیجه‌ی بازی با موفقیت ثبت شد",
      deleted: "بازی با موفقیت حذف شد",
      resultCleared: "نتیجه‌ی بازی با موفقیت پاک شد",
    },
    player: {
      found: "اطلاعات بازیکن با موفقیت دریافت شد",
      profileEmpty: "پروفایل بازیکن هنوز ثبت نشده است",
      updated: "اطلاعات بازیکن با موفقیت به‌روزرسانی شد",
    },
    coach: {
      found: "اطلاعات مربی با موفقیت دریافت شد",
      profileEmpty: "پروفایل مربی هنوز ثبت نشده است",
      updated: "اطلاعات مربی با موفقیت به‌روزرسانی شد",
    },
    referee: {
      found: "اطلاعات داور با موفقیت دریافت شد",
      profileEmpty: "پروفایل داور هنوز ثبت نشده است",
      updated: "اطلاعات داور با موفقیت به‌روزرسانی شد",
    },
    roles: {
      fetched: "نقش‌ها با موفقیت دریافت شد",
    },
    coachDegrees: {
      fetched: "درجات مربیگری با موفقیت دریافت شد",
    },
    refereeLevels: {
      fetched: "درجات داوری با موفقیت دریافت شد",
    },
    dropdown: {
      fetched: "فهرست با موفقیت دریافت شد",
    },
    user: {
      profileFetched: "اطلاعات کاربری با موفقیت دریافت شد",
      profileUpdated: "اطلاعات کاربری با موفقیت به‌روزرسانی شد",
      avatarUploaded: "آواتار با موفقیت بارگذاری شد",
      avatarRemoved: "آواتار با موفقیت حذف شد",
      passwordChanged: "رمز عبور با موفقیت تغییر کرد",
      accountDeleted: "حساب کاربری با موفقیت حذف شد",
    },
  },
  // Short labels rendered next to disabled actions (chips, tooltips). They are
  // deliberately shorter than the matching `error.*` sentences, which stay the
  // text of thrown 403/409 responses.
  advisory: {
    leagueFinished: "دوره‌ی لیگ تمام‌شده قابل ویرایش نیست",
    leagueEdition: {
      deleteStatus: "فقط دوره‌ی غیرفعال یا در حال ثبت‌نام قابل حذف است",
      hasTeams: "این دوره دارای تیم ثبت‌نام‌شده است",
      hasGames: "این دوره دارای بازی است",
      statusFinishedSuperAdminOnly:
        "تغییر وضعیت دوره‌ی تمام‌شده فقط توسط سوپر ادمین مجاز است",
      deadlineRequired:
        "برای وضعیت ثبت‌نام، مهلت ثبت‌نام باید امروز یا آینده باشد",
      minTeams: "برای فعال‌سازی حداقل دو تیم لازم است",
      teamWithoutPlayers:
        "هر تیم برای فعال‌سازی باید حداقل یک بازیکن داشته باشد",
    },
    leagueDenial: {
      NOT_AUTHORIZED: "دسترسی به این عملیات ندارید",
      STATUS_CLOSED: "وضعیت فعلی لیگ اجازه‌ی این عملیات را نمی‌دهد",
      WINDOW_CLOSED: "مهلت ثبت‌نام یا ویرایش راستر به پایان رسیده است",
      UNREGISTER_IN_ACTIVE: "حذف تیم از لیگ فعال ممکن نیست",
      HAS_GAMES: "این تیم در این دوره بازی دارد",
    },
    format: {
      hasGames: "پس از شروع اولین بازی، ساختار دوره‌ی لیگ قابل تغییر نیست",
    },
    leagueRoster: {
      ownRow: "ردیف خودتان قابل تغییر نیست",
      managerOnly: "فقط مدیر یا ادمین",
      birthDateMissing: "تاریخ تولد ثبت نشده",
      tooOld: "خارج از رده سنی",
      inOtherTeam: "در تیم دیگری عضو است",
    },
    leagueSeries: {
      hasEditions: "این لیگ دارای دوره است و قابل حذف نیست",
    },
    groups: {
      groupTooSmall:
        "تعداد تیم‌های گروه {name} کمتر از حد مجاز ({min} تیم) است",
      qualifiersExceedTeams:
        "تعداد صعودکننده‌های گروه {name} ({qualifiers}) بیشتر یا برابر تعداد تیم‌ها ({teams}) است",
      teamUnassigned: "{count} تیم بدون گروه باقی مانده است",
      hasGames: "گروه بازی دارد؛ ترکیب تیم‌ها قفل است",
    },
    games: {
      resultPending: "نتیجه‌ی این بازی هنوز ثبت نشده",
      unscheduled: "تاریخ بازی مشخص نشده",
      homeAwayNotSwapped: "میزبانی در بازی رفت و برگشت جابه‌جا نشده",
      outsideLeaguePeriod: "تاریخ خارج از بازه‌ی دوره‌ی لیگ است",
      leagueNotActive: "دوره‌ی لیگ فعال نیست",
      formatNotSet: "ساختار دوره‌ی لیگ تعیین نشده است",
      formatNotGrouped: "ساختار دوره‌ی لیگ گروهی نیست",
      unfinishedGames: "بازی‌های بدون نتیجه در دوره‌ی لیگ وجود دارد",
      dependentStarted: "بازی وابسته شروع شده است",
      statusLocked: "وضعیت فعلی بازی اجازه‌ی این کار را نمی‌دهد",
      hasReplacement: "این بازی کنسل‌شده جایگزین دارد",
    },
    standings: {
      unresolvedTie:
        "تیم‌های مساوی در گروه {name} در همه معیارها برابرند و ترتیب آن‌ها به‌صورت پیش‌فرض تعیین شده است",
    },
    team: {
      inOpenLeague:
        "این تیم در لیگی که در حال ثبت‌نام یا فعال است ثبت شده و قابل حذف نیست",
      hasGames: "این تیم بازی ثبت‌شده دارد؛ قابل حذف نیست",
    },
  },
} as const;
