<?php
require_once __DIR__.'/common.php';
$error='';
if ($_SERVER['REQUEST_METHOD']==='POST') {
  verify_csrf();
  $name=trim($_POST['full_name']??''); $email=strtolower(trim($_POST['email']??'')); $pass=$_POST['password']??'';
  if ($name==='' || !filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($pass)<8) $error='Ilagay ang pangalan, valid email, at password na hindi bababa sa 8 characters.';
  else {
    try {
      $pdo=db(); $pdo->beginTransaction();
      $q=$pdo->prepare('INSERT INTO users(full_name,email,password_hash) VALUES(?,?,?)');
      $q->execute([$name,$email,password_hash($pass,PASSWORD_DEFAULT)]);
      $uid=(int)$pdo->lastInsertId();
      $pdo->prepare('INSERT INTO payroll_deductions(user_id) VALUES(?)')->execute([$uid]);
      $pdo->commit(); session_regenerate_id(true); $_SESSION['user_id']=$uid; $_SESSION['csrf']=bin2hex(random_bytes(32));
      header('Location: app.php'); exit;
    } catch(Throwable $e) { if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack(); $error='Hindi nagawa ang account. Baka rehistrado na ang email.'; }
  }
}
?><!doctype html><html lang="tl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Create account</title><link rel="stylesheet" href="style.css"></head><body class="auth"><form class="authbox" method="post"><h1>Gumawa ng account</h1><p>Para ma-access ang timecard at payslip sa ibang device.</p><?php if($error):?><div class="error"><?=h($error)?></div><?php endif;?><input type="hidden" name="csrf" value="<?=h(csrf_token())?>"><label>Buong pangalan</label><input name="full_name" required><label>Email</label><input type="email" name="email" required><label>Password (8+ characters)</label><input type="password" name="password" minlength="8" required><button class="primary">Register</button><p>May account na? <a href="login.php">Mag-login</a></p></form></body></html>
