// AppKit bridge, using only the arm64 Objective-C runtime ABI.
// A CGRect travels separately in d0..d3. The preview window never gets
// ordered during --smoke-bg. A private NSBitmapImageRep covers drawRect:.
.const
nsApplication: .asciz "NSApplication"
nsWindow: .asciz "NSWindow"
nsView: .asciz "NSView"
nsString: .asciz "NSString"
nsContext: .asciz "NSGraphicsContext"
surface: .asciz "WhaleLightSurface"
drawABI: .asciz "v@:{CGRect={CGPoint=dd}{CGSize=dd}}"
caption: .asciz "鲸落星港   /   WHALELIGHT     •     ASTRA"
sInstance: .asciz "sharedApplication"
sPolicy: .asciz "setActivationPolicy:"
sStart: .asciz "finishLaunching"
sCreate: .asciz "alloc"
sInit: .asciz "initWithContentRect:styleMask:backing:defer:"
sNoRelease: .asciz "setReleasedWhenClosed:"
sTitle: .asciz "setTitle:"
sText: .asciz "stringWithUTF8String:"
sCenter: .asciz "center"
sAspect: .asciz "setContentAspectRatio:"
sDisplay: .asciz "display"
sDraw: .asciz "drawRect:"
sFrame: .asciz "initWithFrame:"
sHost: .asciz "setContentView:"
sPresent: .asciz "makeKeyAndOrderFront:"
sActivate: .asciz "activateIgnoringOtherApps:"
sNext: .asciz "nextEventMatchingMask:untilDate:inMode:dequeue:"
sType: .asciz "type"
sCode: .asciz "keyCode"
sFlags: .asciz "modifierFlags"
sPos: .asciz "locationInWindow"
sSend: .asciz "sendEvent:"
sVisible: .asciz "isVisible"
sMini: .asciz "isMiniaturized"
sSize: .asciz "bounds"
sImage: .asciz "bitmapImageRepForCachingDisplayInRect:"
sCache: .asciz "cacheDisplayInRect:toBitmapImageRep:"
sCurrent: .asciz "currentContext"
sContext: .asciz "CGContext"
sClose: .asciz "close"
resultSmoke: .asciz "Accessory, hidden NSWindow | frames %d | paints %d | AudioQueue %d | silent buffers %d\n"
.zerofill __DATA,__bss,paints,4,2
.text
.p2align 2
.macro classOf name
 A x0,\name
 bl _objc_getClass
.endm
.macro sendTo target,sel
 A x0,\sel
 bl _sel_registerName
 mov x1,x0
 mov x0,\target
.endm
.macro invoke target,sel
 sendTo \target,\sel
 bl _objc_msgSend
.endm
.macro fullRect
 fmov d0,xzr
 fmov d1,xzr
 mov w8,#960
 scvtf d2,w8
 mov w8,#600
 scvtf d3,w8
.endm

launch:
 enter
 bl _objc_autoreleasePoolPush
 mov x26,x0
 classOf nsApplication
 mov x19,x0
 invoke x19,sInstance
 mov x19,x0
 sendTo x19,sPolicy
 get w2,SMOKE
 bl _objc_msgSend
 invoke x19,sStart
 classOf nsWindow
 mov x20,x0
 invoke x20,sCreate
 mov x20,x0
 sendTo x20,sInit
 mov w2,#15
 mov w3,#2
 mov w4,#0
 fullRect
 bl _objc_msgSend
 mov x20,x0
 cbz x20,LnoApp
 sendTo x20,sNoRelease
 mov w2,#0
 bl _objc_msgSend
 sendTo x20,sAspect
 fmov d0,#8.0
 fmov d1,#5.0
 bl _objc_msgSend
 classOf nsString
 mov x21,x0
 sendTo x21,sText
 A x2,caption
 bl _objc_msgSend
 mov x21,x0
 sendTo x20,sTitle
 mov x2,x21
 bl _objc_msgSend
 invoke x20,sCenter
 classOf nsView
 A x1,surface
 mov x2,#0
 bl _objc_allocateClassPair
 mov x21,x0
 sendTo x21,sDraw
 A x2,viewPaint
 A x3,drawABI
 bl _class_addMethod
 mov x0,x21
 bl _objc_registerClassPair
 invoke x21,sCreate
 mov x21,x0
 sendTo x21,sFrame
 fullRect
 bl _objc_msgSend
 mov x21,x0
 sendTo x20,sHost
 mov x2,x21
 bl _objc_msgSend
 bl render
 get w0,SMOKE
 cbnz w0,Lprivate
 sendTo x20,sPresent
 mov x2,#0
 bl _objc_msgSend
 sendTo x19,sActivate
 mov w2,#1
 bl _objc_msgSend
 b Lbegin
Lprivate:
 sendTo x21,sImage
 fullRect
 bl _objc_msgSend
 mov x25,x0
 cbz x25,LnoApp
Lbegin:
 bl startSound
 mov w0,#8
 bl _clock_gettime_nsec_np
 mov x22,x0
Lloop:
 bl _objc_autoreleasePoolPush
 mov x24,x0
 get w0,SMOKE
 cbnz w0,Lsimulation
Ldispatch:
 sendTo x19,sNext
 mov x2,#-1
 mov x3,#0
 adrp x4,_NSDefaultRunLoopMode@GOTPAGE
 ldr x4,[x4,_NSDefaultRunLoopMode@GOTPAGEOFF]
 ldr x4,[x4]
 mov w5,#1
 bl _objc_msgSend
 cbz x0,Lidle
 mov x23,x0
 invoke x23,sType
 cmp w0,#10
 b.ne Lmouse
 invoke x23,sFlags
 tbz w0,#20,Lkeys
 invoke x23,sCode
 cmp w0,#12
 b.eq Lquit
 b Lforward
Lkeys:
 invoke x23,sCode
 bl key
 get w0,FINISH
 cbnz w0,Lquit
 b Ldispatch
Lmouse:
 cmp w0,#1
 b.ne Lforward
 invoke x23,sPos
 sub sp,sp,#16
 stp d0,d1,[sp]
 invoke x21,sSize
 ldp d0,d1,[sp]
 add sp,sp,#16
 fdiv d0,d0,d2
 fdiv d1,d1,d3
 fmov d2,#1.0
 fsub d1,d2,d1
 mov w8,#960
 scvtf d2,w8
 mov w8,#600
 scvtf d3,w8
 fmul d0,d0,d2
 fmul d1,d1,d3
 fcvtms w0,d0
 fcvtms w1,d1
 cmp w0,#960
 b.hs Lforward
 cmp w1,#600
 b.hs Lforward
 bl click
 b Ldispatch
Lforward:
 sendTo x19,sSend
 mov x2,x23
 bl _objc_msgSend
 b Ldispatch
Lidle:
 invoke x20,sVisible
 cbnz w0,Lsimulation
 invoke x20,sMini
 cbz w0,Lquit
Lsimulation:
 bl tick
 bl render
 get w8,SMOKE
 cbz w8,Lpaint
 sendTo x21,sCache
 mov x2,x25
 fullRect
 bl _objc_msgSend
 b Lpace
Lpaint:
 invoke x21,sDisplay
Lpace:
 mov x0,x24
 bl _objc_autoreleasePoolPop
 get w8,FRAMECOUNT
 add w8,w8,#1
 put w8,FRAMECOUNT
 get w9,SMOKE
 cbz w9,Lclock
 cmp w8,#128
 b.hs Lclose
Lclock:
 I w8,16666667
 add x22,x22,x8
 mov w0,#8
 bl _clock_gettime_nsec_np
 subs x1,x22,x0
 b.le Llag
 mov x8,#1000
 udiv x0,x1,x8
 bl _usleep
 b Lloop
Llag:
 neg x1,x1
 cmp x1,#4095,lsl #12
 csel x22,x0,x22,gt
 b Lloop
Lquit:
 mov x0,x24
 bl _objc_autoreleasePoolPop
Lclose:
 bl stopSound
 invoke x20,sClose
 mov x0,x26
 bl _objc_autoreleasePoolPop
 get w8,SMOKE
 cbz w8,Lok
 sub sp,sp,#32
 get w0,FRAMECOUNT
 A x1,paints
 ldr w1,[x1]
 get w2,AUDIOOK
 get w3,FILLCOUNT
 stp x0,x1,[sp]
 stp x2,x3,[sp,#16]
 A x0,resultSmoke
 bl _printf
 ldp x0,x1,[sp]
 ldp x2,x3,[sp,#16]
 add sp,sp,#32
 cmp w0,#128
 b.lt LnoApp
 cmp w1,#120
 b.lt LnoApp
 cbz w2,LnoApp
 cmp w3,#3
 b.le LnoApp
Lok:
 mov w0,#0
 leave
LnoApp:
 mov w0,#1
 leave

viewPaint:
 enter
 mov x19,x0
 classOf nsContext
 mov x20,x0
 invoke x20,sCurrent
 mov x20,x0
 invoke x20,sContext
 mov x20,x0
 mov w1,#1
 bl _CGContextSetInterpolationQuality
 A x0,bitmap
 ldr x0,[x0]
 bl _CGBitmapContextCreateImage
 mov x21,x0
 invoke x19,sSize
 mov x0,x20
 mov x1,x21
 bl _CGContextDrawImage
 mov x0,x21
 bl _CGImageRelease
 A x0,paints
 ldr w1,[x0]
 add w1,w1,#1
 str w1,[x0]
 leave
