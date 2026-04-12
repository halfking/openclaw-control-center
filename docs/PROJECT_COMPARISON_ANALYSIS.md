# OpenClaw Control Center vs Agent Control Center 对比分析报告

## 执行摘要

本文档对比分析了两个控制中心项目的能力与特性，重点关注多智能体协作、讨论与任务执行控制方面，并提出改进建议。

---

## 一、项目定位对比

### OpenClaw Control Center (OCCC)

**核心定位：**
- 专注于 OpenClaw 的本地控制中心
- 安全第一的设计理念
- 面向非技术操作员的观察和控制界面
- 单设备深度集成

**设计哲学：**
- Official-First：优先使用官方 OpenClaw 接口
- Safety-First：默认只读、本地认证、变更禁用
- Operator-Friendly：为非技术用户提供可观察性和确定性

### Agent Control Center (ACC)

**核心定位：**
- 多设备 OpenClaw 智能体注册中心
- 集中式管理平台
- 跨设备任务调度与仲裁
- 企业级多智能体编排

**设计哲学：**
- Registry-First：设备注册与状态管理
- Coordination-First：跨设备协作与仲裁
- Enterprise-Ready：SSO、权限控制、多租户

---

## 二、核心功能对比

### 2.1 多智能体协作机制

| 功能维度 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **协作模型** | 协作大厅（Hall-First） | 注册中心 + 消息调度 |
| **协作范围** | 单设备内多智能体 | 跨设备多智能体 |
| **讨论机制** | 结构化讨论周期 | 讨论令牌（Token） |
| **实时通信** | SSE 流式传输 | WebSocket + 消息队列 |
| **交接机制** | 结构化交接包 | 仲裁模块自动分配 |

#### OCCC 协作大厅特性

```typescript
// 核心状态模型
type HallTaskStage = "discussion" | "execution" | "review" | "blocked" | "completed";

interface TaskDiscussionCycle {
  cycleId: string;
  openedAt: string;
  openedByParticipantId: string;
  expectedParticipantIds: string[];  // 预期参与者
  completedParticipantIds: string[];   // 已完成参与者
  closedAt?: string;
}

// 结构化交接包
interface StructuredHandoffPacket {
  goal: string;              // 目标
  currentResult: string;     // 当前结果
  doneWhen: string;          // 完成条件
  blockers?: string[];       // 阻塞因素
  nextOwner: string;         // 下一任所有者
  requiresInputFrom?: string[];  // 需要输入的来源
  artifactRefs?: TaskArtifact[];  // 产物引用
}
```

**优势：**
- 明确的讨论周期管理
- 结构化交接保证信息完整性
- 执行锁防止并发冲突
- 实时流式传输提供即时反馈

**劣势：**
- 仅限单设备内协作
- 缺乏跨设备能力
- 无自动任务分配机制

#### ACC 协作机制

```javascript
// 消息调度器
const CONFIG = {
  scanIntervalMs: 30_000,     // 30秒扫描一次
  p0TimeoutMs: 10_000,        // P0: 10秒内必须响应
  p1TimeoutMs: 30_000,        // P1: 30秒内响应
  p2TimeoutMs: 180_000,       // P2: 3分钟
  tokenTimeoutMs: 120_000,    // 令牌持有2分钟不发言则自动传递
};

// 仲裁模块
const DEVICE_CAPABILITIES = {
  'kaixuan-1': {
    role: 'coordinator',
    strengths: ['management', 'deployment', 'kxmemory'],
    model: 'glm-5',
    maxConcurrent: 3
  },
  // ...
};
```

**优势：**
- 跨设备协作能力
- 自动任务分配与负载均衡
- 优先级队列管理
- 故障转移机制

**劣势：**
- 协作机制相对简单
- 缺乏结构化讨论流程
- 无实时流式传输

### 2.2 任务执行控制

| 功能维度 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **任务状态模型** | 5阶段（discussion/execution/review/blocked/completed） | 4状态（queued/assigned/in_progress/done） |
| **执行顺序** | 显式安排执行顺序 | 仲裁模块自动分配 |
| **执行锁** | 有（hall-execution-lock） | 无 |
| **审查机制** | 内置审查流程 | 可选审查门控 |
| **心跳机制** | task-heartbeat | WebSocket 心跳 + 任务心跳 |

#### OCCC 任务执行流程

```
1. Discussion（讨论）
   └─> 多智能体讨论，收集意见
   └─> Manager 做出决策

2. Execution（执行）
   └─> 当前所有者执行任务
   └─> 执行锁保证唯一性
   └─> 可触发多轮自动执行链

3. Review（审查）
   └─> Reviewer 审查结果
   └─> 通过/拒绝

4. Blocked（阻塞）
   └─> 需要人工干预
   └─> 等待新交接

5. Completed（完成）
   └─> 任务完成
```

**关键特性：**
- 执行顺序显式安排
- 执行锁防止并发
- 自动执行链（可配置最大轮次）
- 结构化审查流程

#### ACC 任务执行流程

```
1. Queued（排队）
   └─> 消息调度器扫描
   └─> 按优先级排序

2. Assigned（已分配）
   └─> 仲裁模块选择设备
   └─> 基于能力和负载

3. In Progress（进行中）
   └─> 设备执行任务
   └─> 心跳更新状态

4. Done（完成）
   └─> 任务完成
   └─> 可触发记忆写入
```

**关键特性：**
- 自动任务分配
- 负载均衡
- 故障转移
- 能力匹配

### 2.3 讨论与对话管理

| 功能维度 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **讨论模型** | 结构化讨论周期 | 讨论令牌 |
| **参与者管理** | 基于角色（planner/coder/reviewer/manager） | 基于员工ID |
| **讨论域识别** | 有（7种域） | 无 |
| **消息类型** | 8种（chat/proposal/decision/handoff等） | 基础消息 |
| **实时反馈** | SSE 草稿流 | WebSocket 消息 |

#### OCCC 讨论域识别

```typescript
type HallDiscussionDomain =
  | "engineering"
  | "creative"
  | "analysis"
  | "product"
  | "research"
  | "operations"
  | "general";
```

**优势：**
- 自动识别讨论域
- 基于域选择参与者
- 结构化讨论流程

#### ACC 讨论令牌

```javascript
// 讨论令牌管理
const tokenFile = path.join(dataDir, 'discussion-tokens.json');

// 令牌超时自动传递
tokenTimeoutMs: 120_000,    // 令牌持有2分钟不发言则自动传递
```

**优势：**
- 简单的令牌机制
- 超时自动传递
- 支持在线状态检查

### 2.4 实时通信与流式传输

| 功能维度 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **通信协议** | SSE (Server-Sent Events) | WebSocket |
| **流式传输** | 有（draft_delta 事件） | 无 |
| **实时反馈** | 草稿流 + 持久化消息 | 消息队列 |
| **连接管理** | HTTP 长连接 | WebSocket 连接池 |

#### OCCC SSE 流式传输

```typescript
// 草稿事件类型
type DraftEventType = "draft_start" | "draft_delta" | "draft_complete";

// 实时流式传输
function streamHallDraftReply(
  hallId: string,
  taskCardId: string,
  participantId: string
): AsyncGenerator<DraftEvent>
```

**优势：**
- 实时流式传输
- 草稿状态可见
- 最终持久化保证

#### ACC WebSocket

```javascript
// WebSocket 注册
ws.on('message', (data) => {
  const msg = JSON.parse(data);
  switch (msg.type) {
    case 'register':
    case 'heartbeat':
    case 'task_report':
    case 'employee_status':
    // ...
  }
});
```

**优势：**
- 双向通信
- 设备注册与心跳
- 实时状态更新

### 2.5 安全与权限控制

| 功能维度 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **默认模式** | 只读 | 读写 |
| **认证方式** | 本地令牌 | Casdoor SSO + 本地 JWT |
| **权限控制** | 基于令牌 | 基于角色（admin/user） |
| **变更保护** | 默认禁用 | 需要认证 |
| **审计日志** | 有（operation-audit.log） | 有（task-event-store） |

#### OCCC 安全特性

```typescript
// 默认安全配置
READONLY_MODE = true
LOCAL_TOKEN_AUTH_REQUIRED = true
IMPORT_MUTATION_ENABLED = false
APPROVAL_ACTIONS_ENABLED = false
```

**优势：**
- 安全第一设计
- 默认只读
- 本地令牌认证
- 完整审计日志

#### ACC 安全特性

```javascript
// Casdoor SSO 集成
const casdoor = new SDK({
  endpoint: casdoorEndpoint,
  clientId: casdoorClientId,
  clientSecret: casdoorClientSecret,
  orgName: casdoorOrg,
  appName: casdoorAppName,
});

// 中间件鉴权
app.use('/api/admin/*', mwRequireAdmin);
```

**优势：**
- 企业级 SSO
- 角色权限控制
- 多租户支持

---

## 三、架构对比

### 3.1 技术栈对比

| 层级 | OpenClaw Control Center | Agent Control Center |
|-----|------------------------|---------------------|
| **后端语言** | TypeScript | JavaScript |
| **运行时** | Node.js | Node.js |
| **Web 框架** | 自定义 HTTP 服务器 | Express |
| **实时通信** | SSE | WebSocket (ws) |
| **数据存储** | JSON 文件 | JSON 文件 + PostgreSQL |
| **前端框架** | 自定义 HTML/JS | Vue 3 + Pinia |
| **构建工具** | TypeScript Compiler | Vite |
| **认证** | 本地令牌 | Casdoor SSO + JWT |

### 3.2 数据模型对比

#### OCCC 数据模型

```typescript
// 核心数据结构
interface CollaborationHall {
  hallId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

interface HallTaskCard {
  taskCardId: string;
  hallId: string;
  projectId?: string;
  taskId?: string;
  title: string;
  stage: HallTaskStage;
  status: TaskState;
  currentOwnerParticipantId?: string;
  currentExecutionItem?: HallExecutionItem;
  plannedExecutionOrder: HallExecutionItem[];
  discussionCycle?: TaskDiscussionCycle;
  // ...
}

interface HallMessage {
  messageId: string;
  hallId: string;
  taskCardId?: string;
  kind: MessageKind;
  authorParticipantId: string;
  authorLabel: string;
  content: string;
  createdAt: string;
  payload?: any;
}
```

#### ACC 数据模型

```javascript
// 核心数据结构
{
  gateways: Map,  // Gateway -> { deviceName, employees, lastActivity }
  employees: Map, // employeeId -> { gatewayId, deviceName, ... }
  presence: [],    // 在线状态列表
  tasks: [],       // 任务列表
  projects: [],    // 项目列表
}
```

### 3.3 存储策略对比

| 存储类型 | OpenClaw Control Center | Agent Control Center |
|---------|------------------------|---------------------|
| **配置存储** | JSON 文件 | JSON 文件 + PostgreSQL |
| **任务存储** | runtime/tasks.json | task-store.js + PostgreSQL |
| **消息存储** | runtime/chat-messages.json | forum-store.js + PostgreSQL |
| **审计日志** | runtime/operation-audit.log | task-event-store.js |
| **快照** | runtime/exports/*.json | 无 |

---

## 四、能力差距分析

### 4.1 OCCC 相对于 ACC 的优势

1. **结构化协作流程**
   - 明确的讨论周期
   - 结构化交接包
   - 执行锁机制

2. **实时流式传输**
   - SSE 草稿流
   - 即时反馈
   - 最终持久化

3. **深度 OpenClaw 集成**
   - 直接 CLI/stdout 传输
   - 会话历史集成
   - 工具调用集成

4. **安全设计**
   - 默认只读
   - 本地令牌认证
   - 变更保护

### 4.2 ACC 相对于 OCCC 的优势

1. **跨设备协作**
   - 多设备注册
   - 跨设备任务分配
   - 故障转移

2. **自动任务调度**
   - 仲裁模块
   - 负载均衡
   - 能力匹配

3. **企业级特性**
   - Casdoor SSO
   - 角色权限控制
   - 多租户支持

4. **LLM 配置管理**
   - 集中式配置
   - 模型路由
   - 用量统计

### 4.3 共同缺失的能力

1. **可视化协作界面**
   - 缺乏直观的协作流程可视化
   - 无实时协作状态展示

2. **智能体能力图谱**
   - 无智能体能力可视化
   - 无能力匹配推荐

3. **协作历史分析**
   - 无协作效率分析
   - 无瓶颈识别

4. **实时协作监控**
   - 无协作健康度监控
   - 无异常检测

---

## 五、改进建议

### 5.1 对 OpenClaw Control Center 的改进建议

#### 后端改进

**1. 增强跨设备协作能力**

```typescript
// 新增：设备注册模块
interface DeviceRegistry {
  deviceId: string;
  deviceName: string;
  capabilities: DeviceCapabilities;
  status: 'online' | 'offline' | 'degraded';
  lastSeen: string;
}

interface DeviceCapabilities {
  maxConcurrentTasks: number;
  supportedDomains: HallDiscussionDomain[];
  modelPreferences: string[];
}

// 新增：跨设备任务分配
interface CrossDeviceTaskAssignment {
  taskId: string;
  targetDeviceId: string;
  reason: string;
  estimatedDuration?: number;
}
```

**2. 增强自动任务调度**

```typescript
// 新增：任务调度器
interface TaskScheduler {
  scheduleTask(task: HallTaskCard): Promise<AssignmentResult>;
  rebalanceTasks(): Promise<void>;
  getDeviceLoad(deviceId: string): DeviceLoadInfo;
}

interface AssignmentResult {
  assigned: boolean;
  deviceId?: string;
  reason?: string;
  estimatedStart?: string;
}
```

**3. 增强协作分析**

```typescript
// 新增：协作分析模块
interface CollaborationAnalytics {
  getTaskEfficiency(taskId: string): EfficiencyMetrics;
  getParticipantPerformance(participantId: string): PerformanceMetrics;
  identifyBottlenecks(): Bottleneck[];
  generateInsights(): CollaborationInsight[];
}

interface EfficiencyMetrics {
  discussionDuration: number;
  executionDuration: number;
  reviewDuration: number;
  totalDuration: number;
  handoffCount: number;
  revisionCount: number;
}
```

**4. 增强实时监控**

```typescript
// 新增：协作监控模块
interface CollaborationMonitor {
  getHealthStatus(): CollaborationHealth;
  getActiveCollaborations(): ActiveCollaboration[];
  detectAnomalies(): Anomaly[];
  generateAlerts(): Alert[];
}

interface CollaborationHealth {
  overall: 'healthy' | 'degraded' | 'critical';
  activeTasks: number;
  blockedTasks: number;
  averageResponseTime: number;
  systemLoad: number;
}
```

#### 前端改进

**1. 增强协作可视化**

```typescript
// 新增：协作流程可视化组件
interface CollaborationFlowVisualization {
  renderTaskFlow(taskId: string): void;
  renderParticipantNetwork(): void;
  renderTimeline(taskId: string): void;
  renderHandoffGraph(): void;
}
```

**2. 增强实时状态展示**

```typescript
// 新增：实时状态面板
interface RealTimeStatusPanel {
  showActiveParticipants(): void;
  showTaskProgress(): void;
  showDeviceStatus(): void;
  showSystemHealth(): void;
}
```

**3. 增强协作分析仪表板**

```typescript
// 新增：分析仪表板
interface AnalyticsDashboard {
  showEfficiencyMetrics(): void;
  showParticipantPerformance(): void;
  showBottlenecks(): void;
  showTrends(): void;
}
```

### 5.2 对 Agent Control Center 的改进建议

#### 后端改进

**1. 增强结构化协作流程**

```javascript
// 新增：协作大厅模块
class CollaborationHall {
  constructor() {
    this.halls = new Map();
    this.taskCards = new Map();
    this.messages = new Map();
  }

  createHall(hallId, title) {
    // 创建协作大厅
  }

  createTaskCard(hallId, taskData) {
    // 创建任务卡片
  }

  startDiscussionCycle(taskCardId) {
    // 开始讨论周期
  }

  executeHandoff(taskCardId, handoffPacket) {
    // 执行交接
  }
}

// 新增：结构化交接包
function buildStructuredHandoffPacket(input) {
  return {
    goal: input.goal,
    currentResult: input.currentResult,
    doneWhen: input.doneWhen,
    blockers: input.blockers || [],
    nextOwner: input.nextOwner,
    requiresInputFrom: input.requiresInputFrom || [],
    artifactRefs: input.artifactRefs || []
  };
}
```

**2. 增强实时流式传输**

```javascript
// 新增：SSE 流式传输
class CollaborationStream {
  constructor(req, res) {
    this.req = req;
    this.res = res;
    this.initSSE();
  }

  initSSE() {
    this.res.setHeader('Content-Type', 'text/event-stream');
    this.res.setHeader('Cache-Control', 'no-cache');
    this.res.setHeader('Connection', 'keep-alive');
  }

  sendDraftStart(draftId) {
    this.sendEvent('draft_start', { draftId });
  }

  sendDraftDelta(draftId, delta) {
    this.sendEvent('draft_delta', { draftId, delta });
  }

  sendDraftComplete(draftId, messageId) {
    this.sendEvent('draft_complete', { draftId, messageId });
  }

  sendEvent(event, data) {
    this.res.write(`event: ${event}\n`);
    this.res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}
```

**3. 增强执行锁机制**

```javascript
// 新增：执行锁模块
class ExecutionLockManager {
  constructor() {
    this.locks = new Map();
  }

  async acquireLock(taskCardId, participantId) {
    const lock = this.locks.get(taskCardId);
    if (lock && lock.holder !== participantId) {
      throw new Error('Task is locked by another participant');
    }

    this.locks.set(taskCardId, {
      holder: participantId,
      acquiredAt: Date.now()
    });

    return true;
  }

  async releaseLock(taskCardId, participantId) {
    const lock = this.locks.get(taskCardId);
    if (!lock || lock.holder !== participantId) {
      throw new Error('Lock not held by this participant');
    }

    this.locks.delete(taskCardId);
    return true;
  }

  getLockHolder(taskCardId) {
    const lock = this.locks.get(taskCardId);
    return lock ? lock.holder : null;
  }
}
```

**4. 增强讨论域识别**

```javascript
// 新增：讨论域识别模块
const DOMAIN_SIGNALS = {
  engineering: [
    { pattern: /(代码|编程|开发|工程|接口|api|bug|debug|fix|implement|build)/i, weight: 4 },
    { pattern: /(测试|test|lint|deploy|发布脚本|服务端|前端页面|数据库|schema)/i, weight: 3 },
  ],
  creative: [
    { pattern: /(动画|动效|animation|motion|storyboard|分镜|脚本|style frame|视觉语言|品牌|创意)/i, weight: 4 },
    { pattern: /(海报|设计稿|视觉稿|art direction|创意方向|叙事体验)/i, weight: 3 },
  ],
  analysis: [
    { pattern: /(数据|图表|dashboard|指标|分析|insight|metric|analytics)/i, weight: 3 },
    { pattern: /(可视化|visualization|narrative|storytelling with data)/i, weight: 2 },
  ],
  product: [
    { pattern: /(产品|发布|roadmap|增长|launch|go[- ]to[- ]market|workflow|feature|scope)/i, weight: 3 },
    { pattern: /(用户|体验|user problem|需求范围|优先级|产品方向)/i, weight: 1 },
  ],
  research: [
    { pattern: /(调研|research|benchmark|study|compare|调查|访谈|洞察|评估|研究问题)/i, weight: 4 },
    { pattern: /(证据|evidence|结论结构|假设|synthesis|调查视角|研究框架)/i, weight: 3 },
  ],
  operations: [
    { pattern: /(运营|流程|排期|runbook|support|审批|交接|上线|通知|治理)/i, weight: 3 },
    { pattern: /(handoff|handover|流程设计|责任边界|试运行|值班|incident)/i, weight: 2 },
  ],
};

function inferDiscussionDomain(text) {
  const scores = {};
  for (const [domain, signals] of Object.entries(DOMAIN_SIGNALS)) {
    scores[domain] = signals.reduce((total, signal) => {
      return total + (signal.pattern.test(text) ? signal.weight : 0);
    }, 0);
  }

  const maxScore = Math.max(...Object.values(scores));
  if (maxScore === 0) return 'general';

  return Object.entries(scores)
    .filter(([_, score]) => score === maxScore)
    .map(([domain]) => domain)[0];
}
```

#### 前端改进

**1. 增强协作大厅界面**

```vue
<template>
  <div class="collaboration-hall">
    <!-- 顶部摘要区 -->
    <div class="hall-summary">
      <div class="stat-card">
        <span class="label">活跃任务</span>
        <span class="value">{{ activeTasks }}</span>
      </div>
      <div class="stat-card">
        <span class="label">在线参与者</span>
        <span class="value">{{ onlineParticipants }}</span>
      </div>
      <div class="stat-card">
        <span class="label">讨论中</span>
        <span class="value">{{ inDiscussion }}</span>
      </div>
      <div class="stat-card">
        <span class="label">执行中</span>
        <span class="value">{{ inExecution }}</span>
      </div>
    </div>

    <!-- 任务卡片列表 -->
    <div class="task-cards">
      <TaskCard
        v-for="task in tasks"
        :key="task.taskCardId"
        :task="task"
        @click="selectTask(task)"
      />
    </div>

    <!-- 消息时间线 -->
    <div class="message-timeline">
      <Message
        v-for="message in messages"
        :key="message.messageId"
        :message="message"
        :is-draft="isDraft(message)"
      />
    </div>

    <!-- 输入区域 -->
    <div class="input-area">
      <textarea
        v-model="newMessage"
        placeholder="输入消息..."
        @keydown.ctrl.enter="sendMessage"
      />
      <button @click="sendMessage">发送</button>
    </div>
  </div>
</template>
```

**2. 增强任务卡片组件**

```vue
<template>
  <div class="task-card" :class="`stage-${task.stage}`">
    <div class="task-header">
      <h3>{{ task.title }}</h3>
      <span class="stage-badge">{{ task.stage }}</span>
    </div>

    <div class="task-body">
      <!-- 讨论周期 -->
      <div v-if="task.discussionCycle" class="discussion-cycle">
        <div class="participants">
          <div
            v-for="participantId in task.discussionCycle.expectedParticipantIds"
            :key="participantId"
            class="participant"
            :class="{
              completed: task.discussionCycle.completedParticipantIds.includes(participantId),
              current: participantId === currentSpeaker
            }"
          >
            {{ getParticipantLabel(participantId) }}
          </div>
        </div>
      </div>

      <!-- 执行顺序 -->
      <div v-if="task.plannedExecutionOrder.length > 0" class="execution-order">
        <h4>执行顺序</h4>
        <div class="steps">
          <div
            v-for="(item, index) in task.plannedExecutionOrder"
            :key="index"
            class="step"
            :class="{
              completed: index < currentStepIndex,
              current: index === currentStepIndex,
              pending: index > currentStepIndex
            }"
          >
            <span class="step-number">{{ index + 1 }}</span>
            <span class="step-owner">{{ item.ownerLabel }}</span>
            <span class="step-description">{{ item.description }}</span>
          </div>
        </div>
      </div>

      <!-- 当前所有者 -->
      <div v-if="task.currentOwnerParticipantId" class="current-owner">
        <span class="label">当前所有者：</span>
        <span class="value">{{ getParticipantLabel(task.currentOwnerParticipantId) }}</span>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="task-actions">
      <button v-if="canStartExecution" @click="startExecution">开始执行</button>
      <button v-if="canHandoff" @click="showHandoffDialog">交接</button>
      <button v-if="canReview" @click="showReviewDialog">审查</button>
    </div>
  </div>
</template>
```

**3. 增强实时消息组件**

```vue
<template>
  <div class="message" :class="`kind-${message.kind}`">
    <div class="message-header">
      <span class="author">{{ message.authorLabel }}</span>
      <span class="time">{{ formatTime(message.createdAt) }}</span>
      <span v-if="isDraft" class="draft-indicator">草稿</span>
    </div>

    <div class="message-content">
      <div v-if="isDraft" class="draft-content">
        {{ draftContent }}
        <span class="cursor">|</span>
      </div>
      <div v-else class="final-content">
        {{ message.content }}
      </div>
    </div>

    <!-- 结构化载荷 -->
    <div v-if="message.payload" class="message-payload">
      <div v-if="message.payload.proposal" class="payload-section">
        <h4>提案</h4>
        <p>{{ message.payload.proposal }}</p>
      </div>
      <div v-if="message.payload.decision" class="payload-section">
        <h4>决策</h4>
        <p>{{ message.payload.decision }}</p>
      </div>
      <div v-if="message.payload.handoff" class="payload-section">
        <h4>交接</h4>
        <HandoffPacket :packet="message.payload.handoff" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';

const props = defineProps({
  message: Object,
  isDraft: Boolean
});

const draftContent = ref('');
const eventSource = ref(null);

onMounted(() => {
  if (props.isDraft) {
    // 订阅 SSE 草稿流
    eventSource.value = new EventSource(`/api/hall/events?draftId=${props.message.draftId}`);
    eventSource.value.addEventListener('draft_delta', (event) => {
      const data = JSON.parse(event.data);
      draftContent.value += data.delta;
    });
    eventSource.value.addEventListener('draft_complete', (event) => {
      const data = JSON.parse(event.data);
      eventSource.value.close();
    });
  }
});

onUnmounted(() => {
  if (eventSource.value) {
    eventSource.value.close();
  }
});
</script>
```

### 5.3 融合改进方案

#### 方案一：渐进式融合

**阶段 1：API 层融合**
- OCCC 添加设备注册 API
- ACC 添加协作大厅 API
- 统一数据模型

**阶段 2：功能层融合**
- OCCC 集成 ACC 的仲裁模块
- ACC 集成 OCCC 的结构化协作流程
- 共享实时通信层

**阶段 3：UI 层融合**
- 统一前端框架
- 共享组件库
- 一致的用户体验

#### 方案二：模块化重构

**核心模块划分：**
1. **协作引擎模块**（来自 OCCC）
   - 协作大厅
   - 讨论周期
   - 结构化交接

2. **调度引擎模块**（来自 ACC）
   - 设备注册
   - 任务仲裁
   - 负载均衡

3. **通信引擎模块**（融合）
   - SSE 流式传输
   - WebSocket 双向通信
   - 消息队列

4. **安全引擎模块**（融合）
   - 本地令牌认证
   - SSO 集成
   - 权限控制

5. **分析引擎模块**（新增）
   - 协作效率分析
   - 性能监控
   - 异常检测

---

## 六、实施路线图

### 6.1 短期目标（1-2 个月）

**OCCC 改进：**
1. 添加设备注册模块
2. 实现基础跨设备任务分配
3. 增强协作分析功能

**ACC 改进：**
1. 添加协作大厅模块
2. 实现结构化交接包
3. 添加 SSE 流式传输

### 6.2 中期目标（3-6 个月）

**共同改进：**
1. 统一数据模型
2. 共享核心模块
3. 统一前端框架

**新增功能：**
1. 可视化协作界面
2. 实时监控面板
3. 协作分析仪表板

### 6.3 长期目标（6-12 个月）

**架构重构：**
1. 模块化重构
2. 微服务架构
3. 云原生部署

**高级功能：**
1. AI 辅助协作
2. 智能任务推荐
3. 自适应调度

---

## 七、结论

### 7.1 核心发现

1. **OCCC 优势：**
   - 结构化协作流程完善
   - 实时流式传输体验优秀
   - 安全设计理念先进

2. **ACC 优势：**
   - 跨设备协作能力强
   - 自动任务调度成熟
   - 企业级特性完善

3. **共同不足：**
   - 缺乏可视化协作界面
   - 缺乏协作分析能力
   - 缺乏实时监控功能

### 7.2 推荐方案

**推荐采用方案二：模块化重构**

**理由：**
1. 保留各自优势
2. 降低重构风险
3. 便于渐进式演进
4. 支持独立部署

**实施步骤：**
1. 提取核心模块
2. 定义统一接口
3. 实现模块集成
4. 统一前端框架
5. 完善测试覆盖

### 7.3 预期收益

1. **协作效率提升 30%**
   - 结构化流程减少沟通成本
   - 自动调度减少人工干预
   - 实时反馈加快决策速度

2. **系统可靠性提升 50%**
   - 执行锁防止并发冲突
   - 故障转移保证服务连续
   - 审计日志支持问题追溯

3. **用户体验提升 40%**
   - 可视化界面降低学习成本
   - 实时监控提供透明度
   - 分析洞察支持持续改进

---

## 附录

### A. 术语表

| 术语 | 定义 |
|-----|------|
| Hall | 协作大厅，多智能体共享讨论空间 |
| Task Card | 任务卡片，包含任务状态和执行顺序 |
| Discussion Cycle | 讨论周期，结构化讨论流程 |
| Handoff Packet | 交接包，结构化任务交接信息 |
| Execution Lock | 执行锁，防止并发执行冲突 |
| SSE | Server-Sent Events，服务器推送事件 |
| Draft Delta | 草稿增量，实时流式传输内容 |

### B. 参考资料

1. OpenClaw Control Center 文档
   - ARCHITECTURE.md
   - COLLABORATION_HALL_MVP.md
   - HALL_REPLY_LIFECYCLE.md

2. Agent Control Center 文档
   - ACC-FEATURES.md
   - AGENT-RUNTIME-BOARD-DESIGN.md
   - README.md

### C. 联系方式

如有问题或建议，请联系项目维护团队。

---

*文档版本：1.0*
*创建日期：2026-04-12*
*最后更新：2026-04-12*
