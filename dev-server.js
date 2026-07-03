const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const chokidar = require('chokidar');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = 3000;
const TEX_FILE = path.join(__dirname, 'src', 'cv-yangpengyu.tex');
const DIST_DIR = path.join(__dirname, 'dist');
const PDF_FILE = path.join(DIST_DIR, 'cv-yangpengyu.pdf');

// 确保输出目录存在
if (!fs.existsSync(DIST_DIR)) {
  fs.mkdirSync(DIST_DIR, { recursive: true });
}

// 静态文件服务
app.use(express.static(__dirname));

// 主页面
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LaTeX 热重载预览</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            background: #f5f5f5;
        }
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 1rem 2rem;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }
        .header h1 {
            font-size: 1.5rem;
            font-weight: 600;
        }
        .status {
            display: inline-block;
            margin-left: 1rem;
            padding: 0.25rem 0.75rem;
            background: rgba(255,255,255,0.2);
            border-radius: 20px;
            font-size: 0.875rem;
        }
        .container {
            max-width: 1200px;
            margin: 2rem auto;
            padding: 0 1rem;
        }
        .info {
            background: white;
            padding: 1rem 1.5rem;
            border-radius: 8px;
            margin-bottom: 1.5rem;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .info h2 {
            font-size: 1.125rem;
            color: #333;
            margin-bottom: 0.5rem;
        }
        .info ul {
            list-style: none;
            padding-left: 0;
        }
        .info li {
            padding: 0.5rem 0;
            color: #666;
            font-size: 0.9375rem;
        }
        .info li:before {
            content: "✓ ";
            color: #667eea;
            font-weight: bold;
            margin-right: 0.5rem;
        }
        .preview-container {
            background: white;
            border-radius: 8px;
            padding: 1.5rem;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .preview-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1rem;
        }
        .preview-header h2 {
            font-size: 1.125rem;
            color: #333;
        }
        .reload-btn {
            background: #667eea;
            color: white;
            border: none;
            padding: 0.5rem 1rem;
            border-radius: 6px;
            cursor: pointer;
            font-size: 0.875rem;
            transition: background 0.2s;
        }
        .reload-btn:hover {
            background: #5568d3;
        }
        .iframe-wrapper {
            width: 100%;
            height: calc(100vh - 400px);
            min-height: 600px;
            border: 1px solid #e0e0e0;
            border-radius: 6px;
            overflow: hidden;
        }
        iframe {
            width: 100%;
            height: 100%;
            border: none;
        }
        .compile-info {
            margin-top: 1rem;
            padding: 0.75rem 1rem;
            background: #f8f9fa;
            border-radius: 6px;
            font-size: 0.875rem;
            color: #666;
        }
        .error-message {
            background: #fee;
            border: 1px solid #fcc;
            color: #c33;
            padding: 1rem;
            border-radius: 6px;
            margin-top: 1rem;
            white-space: pre-wrap;
            font-family: monospace;
            font-size: 0.875rem;
            max-height: 300px;
            overflow-y: auto;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>🚀 LaTeX 热重载预览 <span class="status" id="status">● 已连接</span></h1>
    </div>
    <div class="container">
        <div class="info">
            <h2>📋 功能说明</h2>
            <ul>
                <li>编辑 src/cv-yangpengyu.tex 文件，自动重新编译</li>
                <li>编译成功后自动刷新 PDF 预览</li>
                <li>显示编译错误信息（如果有）</li>
                <li>使用 XeLaTeX 编译器，完美支持中文</li>
            </ul>
        </div>
        <div class="preview-container">
            <div class="preview-header">
                <h2>📄 PDF 预览</h2>
                <button class="reload-btn" onclick="reloadPDF()">🔄 手动刷新</button>
            </div>
            <div class="iframe-wrapper">
                <iframe id="pdf-frame" src="/dist/cv-yangpengyu.pdf"></iframe>
            </div>
            <div id="compile-info" class="compile-info">
                等待编译...
            </div>
            <div id="error-message"></div>
        </div>
    </div>

    <script src="/socket.io/socket.io.js"></script>
    <script>
        const socket = io();
        const pdfFrame = document.getElementById('pdf-frame');
        const compileInfo = document.getElementById('compile-info');
        const errorMessage = document.getElementById('error-message');
        const status = document.getElementById('status');

        socket.on('connect', () => {
            status.textContent = '● 已连接';
            status.style.background = 'rgba(76, 175, 80, 0.3)';
        });

        socket.on('disconnect', () => {
            status.textContent = '● 已断开';
            status.style.background = 'rgba(244, 67, 54, 0.3)';
        });

        socket.on('compiling', (data) => {
            compileInfo.textContent = '正在编译...';
            errorMessage.textContent = '';
            errorMessage.style.display = 'none';
        });

        socket.on('compiled', (data) => {
            if (data.success) {
                compileInfo.textContent = '✓ 编译成功 - ' + new Date().toLocaleTimeString();
                reloadPDF();
            } else {
                compileInfo.textContent = '✗ 编译失败 - ' + new Date().toLocaleTimeString();
                errorMessage.textContent = data.error;
                errorMessage.style.display = 'block';
            }
        });

        function reloadPDF() {
            const timestamp = new Date().getTime();
            pdfFrame.src = '/dist/cv-yangpengyu.pdf?t=' + timestamp;
        }

        // 初始加载
        reloadPDF();
    </script>
</body>
</html>
  `);
});

// 编译 LaTeX 文件使用 XeLaTeX
function compileLatex() {
  return new Promise((resolve, reject) => {
    // 在 src 目录中运行 xelatex，这样相对路径才能正确解析
    const srcDir = path.join(__dirname, 'src');
    const texFile = 'cv-yangpengyu.tex';
    const command = `cd "${srcDir}" && xelatex -interaction=nonstopmode -output-directory="../${path.basename(DIST_DIR)}" "${texFile}"`;

    exec(command, { cwd: srcDir }, (error, stdout, stderr) => {
      if (error) {
        console.error('✗ XeLaTeX 编译失败:', error.message);
        reject({
          success: false,
          error: stderr || stdout || error.message
        });
      } else {
        console.log('✓ XeLaTeX 编译成功');
        resolve({ success: true });
      }
    });
  });
}

// 通知客户端编译状态
function notifyCompiling() {
  io.emit('compiling');
}

function notifyCompiled(result) {
  io.emit('compiled', result);
}

// 监听 LaTeX 文件变化
const watcher = chokidar.watch(TEX_FILE, {
  persistent: true,
  ignoreInitial: false
});

watcher.on('change', async (path) => {
  console.log(`📝 检测到文件变化: ${path}`);

  // 添加短暂延迟，避免频繁编译
  await new Promise(resolve => setTimeout(resolve, 500));

  notifyCompiling();

  try {
    const result = await compileLatex();
    notifyCompiled(result);
  } catch (error) {
    notifyCompiled(error);
  }
});

watcher.on('ready', () => {
  console.log('👀 正在监听文件变化...');

  // 初始编译
  (async () => {
    notifyCompiling();
    try {
      const result = await compileLatex();
      notifyCompiled(result);
    } catch (error) {
      notifyCompiled(error);
    }
  })();
});

// 启动服务器
server.listen(PORT, () => {
  console.log(`🚀 开发服务器启动成功！`);
  console.log(`📍 访问地址: http://localhost:${PORT}`);
  console.log(`📄 监听文件: ${TEX_FILE}`);
  console.log(`📦 输出目录: ${DIST_DIR}`);
  console.log(`🔧 编译器: XeLaTeX`);
});

// 优雅关闭
process.on('SIGINT', () => {
  console.log('\n👋 正在关闭服务器...');
  watcher.close();
  server.close(() => {
    console.log('✓ 服务器已关闭');
    process.exit(0);
  });
});
