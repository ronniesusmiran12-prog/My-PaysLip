<?php
require_once __DIR__.'/common.php';
$u=require_login();
if($_SERVER['REQUEST_METHOD']!=='GET') verify_csrf();
$pdo=db();$uid=(int)$u['id'];$action=$_GET['action']??'';
if($action==='profile_photo'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $file=$_FILES['photo']??null;
 if(!$file||$file['error']!==UPLOAD_ERR_OK)json_out(['error'=>'Choose a profile picture to upload.'],422);
 if($file['size']>2*1024*1024)json_out(['error'=>'The profile picture must be 2 MB or smaller.'],422);
 $image=@getimagesize($file['tmp_name']);
 $mime=(new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
 $extensions=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
 if(!$image||!isset($extensions[$mime])||$image['mime']!==$mime)json_out(['error'=>'Only valid JPG, PNG, or WebP images are allowed.'],422);
 if($image[0]>4096||$image[1]>4096||$image[0]*$image[1]>16000000)json_out(['error'=>'The image dimensions are too large.'],422);
 $directory=__DIR__.'/uploads/avatars';
 if(!is_dir($directory)&&!mkdir($directory,0750,true)&&!is_dir($directory))json_out(['error'=>'Could not prepare profile photo storage.'],500);
 $filename='user_'.$uid.'_'.bin2hex(random_bytes(16)).'.'.$extensions[$mime];
 if(!move_uploaded_file($file['tmp_name'],$directory.'/'.$filename))json_out(['error'=>'Could not save the profile picture.'],500);
 $oldPhoto=$u['profile_photo']??'';
 $relativePath='uploads/avatars/'.$filename;
 $q=$pdo->prepare('UPDATE users SET profile_photo=? WHERE id=?');$q->execute([$relativePath,$uid]);
 if(preg_match('/^uploads\/avatars\/user_'.preg_quote((string)$uid,'/').'_[a-f0-9]{32}\.(?:jpg|png|webp)$/',$oldPhoto)){
  $oldPath=__DIR__.'/'.$oldPhoto;
  if(is_file($oldPath)&&!unlink($oldPath))error_log('Unable to remove previous profile photo for user '.$uid);
 }
 json_out(['ok'=>true,'profile_photo'=>$relativePath]);
}
if($action==='load'){
 $q=$pdo->prepare('SELECT work_date,date_format(time_in,"%H:%i") time_in,date_format(time_out,"%H:%i") time_out,date_format(lunch_out,"%H:%i") lunch_out,date_format(lunch_in,"%H:%i") lunch_in,date_format(coffee_out,"%H:%i") coffee_out,date_format(coffee_in,"%H:%i") coffee_in,break_hours,overtime_hours,day_type,notes FROM attendance WHERE user_id=? ORDER BY work_date DESC');$q->execute([$uid]);$att=$q->fetchAll();
 $q=$pdo->prepare('SELECT holiday_date,holiday_name,holiday_type FROM holidays WHERE user_id=? ORDER BY holiday_date');$q->execute([$uid]);$hol=$q->fetchAll();
 $q=$pdo->prepare('SELECT * FROM payroll_deductions WHERE user_id=?');$q->execute([$uid]);$ded=$q->fetch()?:[];
 json_out(['user'=>$u,'attendance'=>$att,'holidays'=>$hol,'deductions'=>$ded,'csrf'=>csrf_token()]);
}
if($action==='attendance'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $d=json_input();$date=$d['work_date']??'';$break=(float)($d['break_hours']??1);$overtime=(float)($d['overtime_hours']??0);$type=$d['day_type']??'regular';$times=[];
 foreach(['time_in','time_out','lunch_out','lunch_in','coffee_out','coffee_in'] as $field){$value=$d[$field]??null;if($value==='')$value=null;if($value!==null&&(!is_string($value)||!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/',$value)))json_out(['error'=>'Invalid attendance time'],422);$times[$field]=$value;}
 if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$date)||$break<0||$break>12||$overtime<0||$overtime>24||!in_array($type,['auto','regular','rest','regularHoliday','specialHoliday','specialWorking','regularHolidayRest','specialHolidayRest'],true))json_out(['error'=>'Invalid attendance details'],422);
 $breakUpdates=[];foreach(['lunch_out','lunch_in','coffee_out','coffee_in'] as $field){if(array_key_exists($field,$d))$breakUpdates[]=$field.'=VALUES('.$field.')';}
 $sql='INSERT INTO attendance(user_id,work_date,time_in,time_out,lunch_out,lunch_in,coffee_out,coffee_in,break_hours,overtime_hours,day_type,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE time_in=VALUES(time_in),time_out=VALUES(time_out)'.($breakUpdates?','.implode(',',$breakUpdates):'').',break_hours=VALUES(break_hours),overtime_hours=VALUES(overtime_hours),day_type=VALUES(day_type),notes=VALUES(notes)';
 $q=$pdo->prepare($sql);
 $q->execute([$uid,$date,$times['time_in'],$times['time_out'],$times['lunch_out'],$times['lunch_in'],$times['coffee_out'],$times['coffee_in'],$break,$overtime,$type,substr((string)($d['notes']??''),0,255)]);json_out(['ok'=>true]);
}
if($action==='delete'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $d=json_input();$q=$pdo->prepare('DELETE FROM attendance WHERE user_id=? AND work_date=?');$q->execute([$uid,$d['work_date']??'']);json_out(['ok'=>true]);
}
if($action==='settings'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $d=json_input();$rate=(float)($d['daily_rate']??755);$hours=(float)($d['paid_hours']??8);$break=(float)($d['break_hours']??1);$start=$d['duty_start']??'14:00';$end=$d['duty_end']??'23:00';$rest=$d['rest_day']??'Thursday';$name=trim($d['full_name']??'');
 if($rate<=0||$hours<=0||$hours>24||$break<0||!preg_match('/^\d{2}:\d{2}$/',$start)||!preg_match('/^\d{2}:\d{2}$/',$end)||!in_array($rest,['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],true)||$name==='')json_out(['error'=>'Invalid settings'],422);
 $q=$pdo->prepare('UPDATE users SET full_name=?,daily_rate=?,paid_hours=?,break_hours=?,duty_start=?,duty_end=?,rest_day=? WHERE id=?');$q->execute([$name,$rate,$hours,$break,$start,$end,$rest,$uid]);json_out(['ok'=>true]);
}
if($action==='deductions'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $d=json_input();$q=$pdo->prepare('UPDATE payroll_deductions SET sss=?,philhealth=?,pagibig=?,hic=?,tax=?,other_deductions=? WHERE user_id=?');
 $q->execute([(float)($d['sss']??0),(float)($d['philhealth']??0),(float)($d['pagibig']??0),(float)($d['hic']??0),(float)($d['tax']??0),(float)($d['other_deductions']??0),$uid]);json_out(['ok'=>true]);
}
if($action==='holiday'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $d=json_input();$date=$d['holiday_date']??'';$name=trim($d['holiday_name']??'');$type=$d['holiday_type']??'specialHoliday';
 if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$date)||$name===''||!in_array($type,['regularHoliday','specialHoliday'],true))json_out(['error'=>'Invalid holiday'],422);
 $q=$pdo->prepare('INSERT INTO holidays(user_id,holiday_date,holiday_name,holiday_type) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE holiday_name=VALUES(holiday_name),holiday_type=VALUES(holiday_type)');$q->execute([$uid,$date,$name,$type]);json_out(['ok'=>true]);
}
if($action==='holiday_delete'&&$_SERVER['REQUEST_METHOD']==='POST'){$d=json_input();$q=$pdo->prepare('DELETE FROM holidays WHERE user_id=? AND holiday_date=?');$q->execute([$uid,$d['holiday_date']??'']);json_out(['ok'=>true]);}
json_out(['error'=>'Unknown action'],404);
