  /* ---------------- constants & state ---------------- */
  const STORAGE_KEY = window.__RIXU_STORAGE_KEY || 'rixu.schedule.v1';
  const NOTIFY_STORE = STORAGE_KEY + '.notified';
  const TOMBSTONE_KEY = STORAGE_KEY + '.tombstones';
  const SYNC_CONFIG_KEY = STORAGE_KEY + '.gist-sync';
  const SYNC_FILE = 'rixu-sync.json';
  const PIBB_LOG_KEY = STORAGE_KEY + '.pibb-log';
  const SYNC_SEED_AT = new Date('2026-10-20T00:00:00+08:00').getTime();
  const EXPORTED = !!window.__RIXU_EXPORTED__;
  const EXPORT_STAMP = window.__RIXU_EXPORTED_AT || '';
  const WEEKDAYS = ['日','一','二','三','四','五','六'];
  const WEEKDAYS_LONG = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  const MONTHS_EN = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
  const CATEGORIES = {
    '作业':{color:'#a85034',bg:'#f4e3da'},
    '课程':{color:'#83633e',bg:'#f0e7d7'},
    '实验':{color:'#426c5e',bg:'#e0ebe4'},
    '考试':{color:'#973b3b',bg:'#f4dede'},
    '活动':{color:'#66537e',bg:'#e9e3f0'},
    '生活':{color:'#687747',bg:'#e9eedb'},
    '其他':{color:'#746d5f',bg:'#eee9de'}
  };
  const COURSE_PALETTE = [
    {fg:'#9c4229',bg:'#f4dfd5'},
    {fg:'#3f695a',bg:'#dfeae3'},
    {fg:'#4e5f83',bg:'#e3e8f1'},
    {fg:'#7b5a33',bg:'#f0e4d0'},
    {fg:'#794b70',bg:'#eee0eb'},
    {fg:'#5c6b3c',bg:'#e8ecd9'},
    {fg:'#884848',bg:'#f5e0df'},
    {fg:'#41657a',bg:'#e1eaf0'}
  ];
  const ICON = {
    bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>',
    check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
    edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>',
    trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>',
    arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  // 通过对话新增的日程：只追加一次，刷新页面后也不会重复。
  const CHAT_UPDATES = [];
  const CHAT_APPLIED_KEY = STORAGE_KEY + '.chat-applied';
  const EXAM_DETAIL_KEY = STORAGE_KEY + '.exam-details-v2';
  const EXAM_DETAIL_UPDATES = [];
  const CLEANED_THROUGH_KEY = STORAGE_KEY + '.cleaned-through';
  const CLEANED_IDS_KEY = STORAGE_KEY + '.cleaned-external-ids';

  const MEMO_STORAGE_KEY = STORAGE_KEY + '.memos';
  const MEMO_APPLIED_KEY = MEMO_STORAGE_KEY + '.updates-applied';
  const MEMO_UPDATES = [];
  const MEMO_COLORS = [
    {bg:'#f6e7bd',ink:'#5c4824'},
    {bg:'#e2ebdf',ink:'#405b45'},
    {bg:'#f3ded5',ink:'#6b4638'},
    {bg:'#e8e3f0',ink:'#514663'}
  ];
  const HABIT_KEY = STORAGE_KEY + '.habits';
  const HABIT_LOG_KEY = STORAGE_KEY + '.habit-logs';
  const REVIEW_KEY = STORAGE_KEY + '.reviews';
  const REVIEW_REMIND_KEY = STORAGE_KEY + '.review-reminded';
  const HABIT_COLOR_PALETTE = ['#b85c40','#c1853f','#7e8f4e','#4d806b','#4f7390','#75609a','#a0607c','#8a7060'];
  const CLASS_KEY = STORAGE_KEY + '.classes';
  const SEMESTER_KEY = STORAGE_KEY + '.semester';
  const MATERIAL_KEY = STORAGE_KEY + '.materials';
  const FOCUS_KEY = STORAGE_KEY + '.focus-sessions';
  const DELIGHT_KEY = STORAGE_KEY + '.delight';
  const SCHEMA_KEY = STORAGE_KEY + '.schema';
  const SCHEMA_VERSION = 5;
  const RIXU_STORAGE = (function(){
    let backing=null;
    try{backing=(typeof window!=='undefined'&&window.localStorage)?window.localStorage:null;}catch(e){}
    function getItem(key){try{return backing?backing.getItem(key):null;}catch(e){return null;}}
    function setItem(key,value){try{if(!backing) return false;backing.setItem(key,String(value));return true;}catch(e){return false;}}
    function removeItem(key){try{if(backing) backing.removeItem(key);}catch(e){}}
    function readJSON(key,fallback){
      try{const raw=getItem(key);return raw===null?fallback:JSON.parse(raw);}catch(e){return fallback;}
    }
    function writeJSON(key,value){return setItem(key,JSON.stringify(value));}
    return {getItem:getItem,setItem:setItem,removeItem:removeItem,readJSON:readJSON,writeJSON:writeJSON};
  })();
  const DEFAULT_SEMESTER = {name:'示例学期',start:'2027-03-01',updatedAt:0};
  const NEXT_SEMESTER = {name:'示例学期 · 下学期',start:'2027-08-30',updatedAt:0};
  const CLASS_TIMES = [
    null,
    ['08:15','09:00'],['09:10','09:55'],['10:15','11:00'],['11:10','11:55'],
    ['13:50','14:35'],['14:45','15:30'],['15:40','16:25'],['16:45','17:30'],
    ['17:40','18:25'],['19:20','20:05'],['20:15','21:00'],['21:10','21:55']
  ];
  const DEFAULT_CLASSES = [];
  const NEXT_DEFAULT_CLASSES = [];
  const OLD_SPRING_CLASS_IDS = [];
  const TIMETABLE_PRESET_ID = 'public-demo-v1';
  const TIMETABLE_PRESET_KEY = STORAGE_KEY + '.timetable-preset';
  const SEMESTER_ARCHIVE_KEY = STORAGE_KEY + '.semester-archive';

  const els = {};
  let tasks = [];
  let memos = [];
  let focusSessions = [];
  let editingMemoId = null;
  let selectedDate = todayKey();
  let weekStart = startOfWeek(parseKey(selectedDate));
  let calCursor = new Date(parseKey(selectedDate).getFullYear(),parseKey(selectedDate).getMonth(),1);
  let calendarDate = startOfDay(parseKey(todayKey()));
  let calendarMode = 'month';
  let editingId = null;
  let quickDraft = null;
  let deadlineAuto = true;
  let flashId = null;
  let confirmResolver = null;
  let courseFilter = '';
  let ddlOverdueOpen = false;
  let focusTaskId = null;
  let focusOffset = 0;
  let tombstones = {tasks:{},memos:{}};
  let habits = [];
  let habitLogs = {};
  let reviews = [];
  let currentView = 'today';
  let reviewWeekStart = startOfWeek(new Date());
  let editingHabitId = null;
  let habitColorDraft = HABIT_COLOR_PALETTE[0];
  let reviewSaveTimer = null;
  let reviewRemindTimer = null;
  let syncConfig = {gistId:'',token:'',auto:false,lastSyncAt:0};
  let pibbSyncLog = [];
  let syncTimer = null;
  let syncReady = false;
  let applyingSync = false;
  let syncing = false;
  let classSchedule = [];
  let semesterConfig = Object.assign({}, DEFAULT_SEMESTER);
  let courseMaterials = [];
  let editingClassId = null;
  let scheduleWeekOffset = 0;
  let activeCourse = '';
