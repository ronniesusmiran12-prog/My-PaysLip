<?php
require_once __DIR__.'/common.php';
if(current_user()){header('Location: app.php');exit;}
$error='';
if($_SERVER['REQUEST_METHOD']==='POST'){
 verify_csrf(); $email=strtolower(trim($_POST['email']??''));$pass=$_POST['password']??'';
 $q=db()->prepare('SELECT id,password_hash FROM users WHERE email=?');$q->execute([$email]);$u=$q->fetch();
 if($u&&password_verify($pass,$u['password_hash'])){session_regenerate_id(true);$_SESSION['user_id']=$u['id'];$_SESSION['csrf']=bin2hex(random_bytes(32));header('Location: app.php');exit;}
 $error='Mali ang email o password.';
}
?><!doctype html><html lang="tl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Login</title><link rel="stylesheet" href="style.css"></head><body class="auth"><form class="authbox" method="post"><h1>My Timecard & Payslip</h1><p>Mag-login sa account mo.</p><?php if($error):?><div class="error"><?=h($error)?></div><?php endif;?><input type="hidden" name="csrf" value="<?=h(csrf_token())?>"><label>Email</label><input type="email" name="email" required><label>Password</label><input type="password" name="password" required><button class="primary">Login</button><p>Wala pang account? <a href="register.php">Register</a></p></form></body></html>
