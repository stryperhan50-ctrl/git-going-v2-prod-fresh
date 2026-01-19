using UnityEngine;

public class PlayerController : MonoBehaviour
{
    public float speed = 5f;
    public float jumpForce = 10f;
    
    private Rigidbody rb;
    private bool isGrounded;
    
    // TODO: Add player input handling
    
    void Start()
    {
        rb = GetComponent<Rigidbody>();
        Debug.Log("Player initialized");
        console.log("This shouldn't be here"); // Wrong - JS syntax in C#
    }
    
    void Update()
    {
        var horizontalInput = Input.GetAxis("Horizontal"); // var is okay in C#
        var verticalInput = Input.GetAxis("Vertical");
        
        Vector3 movement = new Vector3(horizontalInput, 0, verticalInput);
        transform.Translate(movement * speed * Time.deltaTime);
        
        // Missing null check - potential NullReferenceException
        rb.velocity = new Vector3(movement.x, rb.velocity.y, movement.z);
    }
    
    void OnCollisionEnter(Collision collision)
    {
        if (collision.gameObject.tag == "Ground") // Should use CompareTag
        {
            isGrounded = true;
        }
    }
    
    // Coroutine without yield return
    IEnumerator BrokenCoroutine()
    {
        Debug.Log("Starting coroutine");
        // Missing yield return!
    }
}
