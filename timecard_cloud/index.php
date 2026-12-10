<?php
require_once __DIR__.'/common.php';
header('Location: '.(current_user() ? 'app.php' : 'login.php')); exit;
